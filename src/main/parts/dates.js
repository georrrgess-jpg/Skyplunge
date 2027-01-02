'use strict';
// "Dinner Thursday the fourteenth", and the 14th is a Wednesday: one short question before anything is written down, see ../tasks/misfit.js.
// It is asked before the reminders and the calendar hear the sentence, and only when one of them would do something with it.
const { misfit, label, settled } = require('../tasks/misfit');

module.exports = (ctx) => {
  const { talk, agent } = ctx;
  let inside = false;
  const others = (text, about) => {
    inside = true;
    try {
      for (const s of talk.skills) {
        if (s === skill) continue;
        const found = s.match(text, about);
        if (found) return found;
      }
      return null;
    } finally {
      inside = false;
    }
  };
  const skill = {
    order: 0.58,
    match(text, info = {}) {
      if (inside || info.wasAsked || !/day\b/i.test(text) || /^(?:what|when|which|is|was|how|who)\b/i.test(text)) return null;
      const fit = misfit(text), ask = ctx.parts.hand?.ask;
      if (!fit || !ask || !others(settled(fit, fit.said), { ...info, practice: undefined, running: agent?.running })) return null;
      const days = [fit.said, fit.near].sort((a, b) => a - b);
      return { care: 'certain', run: () => ask({
        question: `The ${label(fit.said).replace(/^\w+ the /, '')} is a ${label(fit.said).split(' ')[0]}. ${label(days[0])}, or ${label(days[1])}?`,
        options: days.map((day) => ({ label: label(day), words: [label(day).split(' ')[0], label(day).replace(/^\w+ /, '')], day })), none: 'Okay, I’ll leave it.',
        async then([one]) {
          const found = others(settled(fit, one.day), { ...info, running: agent?.running });
          return found ? found.run() : null;
        },
      }) };
    },
  };
  talk.use(skill);
  talk.oddDate = (text, info) => skill.match(text, info) || ctx.parts.zones?.skill.match(text, info)
    || ctx.parts.terms?.tonight.match(text, { ...info, running: agent?.running }); // the calendar hears a sentence before the skills do
  return { skill };
};
