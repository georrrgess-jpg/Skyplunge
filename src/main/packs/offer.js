'use strict';
// The next step, offered once the job is done: "Should I put it in your calendar?" A yes does it.
// Kept to what helps: nothing that they never want, see ../crew/offers.js, and nothing after a request of one click.
// The answer is heard in ../session.js.
const KEEP = 3 * 60e3;

/** What Bob says of them, as they would say it themselves: "remind you to check in" becomes "remind me to check in". */
const asTheirs = (s) => s
  .replace(/\byou(?:'|’)re\b/gi, "I'm").replace(/\byou(?:'|’)ve\b/gi, "I've").replace(/\byourself\b/gi, 'myself').replace(/\byours\b/gi, 'mine').replace(/\byour\b/gi, 'my')
  .replace(/\b(remind|tell|show|give|send|call|let|help|wake|make|get|read|book|find|bring|warn|notify|ping|buy|order|draft|write|keep|for|to|with|by|from|about|of|at|on|between|and|near|around|before|after|behind|without|than|like|suits?|fits?|reach|join|meet|save|cost) you\b(?! (?:to )?(?:have|had|are|were|want|need|like|sent|asked|said|wrote|made|saved|downloaded)\b)/gi, '$1 me').replace(/(?<=\w )you(?=\s*(?:$|[,.;:!?]))/gi, 'me').replace(/\byou\b/gi, 'I');

/** And what is written as an order, "remind me to ask my boss", as he asks for it: "remind you to ask your boss". */
const asOurs = (s) => s.replace(/\bI(?:'|’)m\b/g, 'you’re').replace(/\bI(?:'|’)ve\b/g, 'you’ve').replace(/\bmyself\b/gi, 'yourself').replace(/\bmine\b/gi, 'yours').replace(/\bmy\b/gi, 'your').replace(/\bme\b/gi, 'you').replace(/\bI am\b/g, 'you are').replace(/\bI\b/g, 'you');

/**
 * "Look up the opening hours": of what stands in the talk before it, which only the model has. A name, a day or an hour of
 * its own makes it plain to anybody.
 */
const leansBack = (request) => /^(?:yes, )?(?:look (?:it |that |them )?up|search|google|find out|check|set (?:a|the) timer|remind me|start (?:a|the) timer)\b/i.test(request) && !/\d|["“]|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight|today|tonight|tomorrow|morning|evening|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i.test(request) && /\b(?:it|its|them|their|that|those|these|this|there|the|one|both)\b/i.test(request.replace(/\bsearch the web\b/i, 'search'));

/** "add it to your calendar" as a question, and as the request it stands for. */
function asQuestion(what) {
  const plain = what.trim().replace(/^(?:(?:should|shall|can|could) i|(?:do you )?want me to|would you like me to|i can|i could)\s+/i, '').replace(/[?.!\s]+$/, '');
  const lower = `${plain.charAt(0).toLowerCase()}${plain.slice(1)}`, request = `Yes, ${asTheirs(lower)}`;
  return { question: `Should I ${asOurs(lower)}?`, request, ...(leansBack(request) ? { leans: true } : {}) };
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
