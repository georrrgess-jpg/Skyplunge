'use strict';
// "How much did that cost?" is answered on this PC, from the books the agent
// keeps for each request. Asking the model would cost more than many a request.

const FRESH_MS = 10 * 60e3; // after this, "that" means something else

const LAST = /^(?:how much|what) did (?:that|it|this|the last|that last)(?: (?:one|job|request|question|answer))?(?: just)? cost(?: me| you| us)?$/;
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
  let last, all, free, mine, answers;
  const reset = () => {
    last = null;
    all = free = 0;
    answers = talk.chat?.last;
  };
  reset();
  const book = (entry) => {
    last = { ...entry, at: Date.now() };
    all++;
  };
  agent.on('spent', (s) => s.turns && book({ kind: 'job', ...s }));
  talk.on('cost', (usd) => usd === 0 && reset()); // he was woken up
  talk.on('caption', (c) => {
    // A job has its own report, and what he says about money is no request.
    if (c.kind !== 'done' || agent.running || !c.text || c.text === mine || c.text === 'Stopped.') return;
    const answer = talk.chat?.last;
    if (answer && answer !== answers) {
      answers = answer;
      book({ kind: 'answer', ...answer });
      return;
    }
    book({ kind: 'free' });
    free++;
  });

  const total = () => `Since you woke me it’s ${money(talk.cost)}, speech included.`;
  const aboutLast = () => {
    if (last.kind === 'free') return `Nothing. I did that on this PC without asking OpenAI. ${total()}`;
    if (last.kind === 'answer') return `That answer cost ${money(last.usd)}${last.searches ? ', mostly for searching the web' : ''}. ${total()}`;
    return `That took ${last.turns === 1 ? 'one step' : `${last.turns} steps`} and cost ${money(last.usd)}. ${total()}`;
  };
  const aboutAll = () => `${total()}${free ? ` I did ${free} of ${all} requests on this PC for free.` : ''}`;

  talk.use({
    match(text, { running, wasAsked }) {
      if (running || wasAsked) return null;
      const t = text.toLowerCase().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|and|so)[ ,]+)*(?:bob[ ,]+)?/, '').replace(/,? (?:bob|please)$/, '').trim();
      const fresh = last && Date.now() - last.at < FRESH_MS;
      const tell = TOTAL.some((re) => re.test(t)) ? aboutAll : fresh && LAST.test(t) ? aboutLast : null;
      return tell && { care: 'soon', run: async () => ({ answer: (mine = tell()) }) };
    },
  });
  return { last: () => last };
}

module.exports = spending;
module.exports.money = money;
