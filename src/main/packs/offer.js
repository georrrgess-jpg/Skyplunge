'use strict';
// The next step, offered once the job is done: "Should I put it in your calendar?" A yes does it.
// Kept to what helps: nothing that they never want, see ../crew/offers.js, and nothing after a request of one click.
// The answer is heard in ../session.js.
const KEEP = 3 * 60e3;

/** "add it to your calendar" as a question, and as the request it stands for. */
function asQuestion(what) {
  const plain = what.trim().replace(/^(?:(?:should|shall|can|could) i|(?:do you )?want me to|would you like me to|i can|i could)\s+/i, '').replace(/[?.!\s]+$/, '');
  return { question: `Should I ${plain.charAt(0).toLowerCase()}${plain.slice(1)}?`, request: `Yes, ${plain.charAt(0).toLowerCase()}${plain.slice(1)}` };
}

module.exports = {
  order: 90,
  brief: `offer NEXT STEP        on the line before done: the one next step they most likely want, worked out and ready to go: offer add the flight to your calendar. Only after real work, only what you can do, no filler`,
  ops: {
    offer: {
      quiet: true,
      parse: (rest) => {
        if (rest.trim().length < 6) throw new Error('offer needs the next step');
        return { text: rest.trim().slice(0, 160) };
      },
      describe: () => '',
      run: async (agent, { text }) => {
        if (agent.by) return; // a task of its own has nobody there to answer
        const offer = asQuestion(text);
        if (agent.offers ? !agent.offers.may(offer.question) : (agent.declined || 0) >= 2) return;
        agent.offers?.made();
        agent.offered = { ...offer, at: Date.now(), next: true };
      },
    },
  },
  asQuestion,
  /** The offer that is still open, if there is one. */
  open: (agent) => (agent.offered && Date.now() - agent.offered.at < KEEP ? agent.offered : null),
};
