'use strict';
// Tells the model of the one to three things Bob does by himself that a job may be about. A sentence that the quick ways did not
// understand used to reach it without a word about study cards, a scoreboard or the calendar, so it went for the mouse. Which
// words count for which is in ../../renderer/abilities.js; `bob say` is in ./features.js and is carried out in ../parts/features.js.
const { ABILITIES } = require('../../renderer/abilities.js');

const KNOWN = ABILITIES.filter((a) => a.on).map((a) => ({ ...a, on: new RegExp(`\\b${a.on}\\b`, 'i') }));
/** The abilities that these words are about, at most three. */
const fitting = (text) => KNOWN.filter((a) => a.on.test(text)).slice(0, 3);

const pack = (module.exports = {
  fitting,
  fits: [],
  order: 63.5,
  // A page that speaks of a birthday is read with a longer text than what somebody says.
  when: { test: (text) => (pack.fits = String(text).length < 600 ? fitting(String(text)) : []).length > 0 },
  get section() {
    return `# What you have built in for this
\`bob say "SENTENCE"\` has it done at once by a tool of yours, without mouse or browser. One plain sentence in the form of the example, with their words:
${pack.fits.map((a) => `- ${a.text}: "${a.example}"`).join('\n')}
Only if that is what they want.`;
  },
});
