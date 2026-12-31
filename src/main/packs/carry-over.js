'use strict';
// The way of the model into "Carry over", for wishes in words that ../carry-over/phrases.js does not take by itself. It names
// the two places and nothing else: finding the values, the card, the question and the reading back are done here, and no
// value comes back to it.
const has = (words) => `(?=[^]*\\b(?:${words})\\b)`;

module.exports = {
  order: 72,
  when: new RegExp(`^${has('put(?:s|ting)?|enter(?:s|ing)?|add(?:s|ing)?|cop(?:y|ies|ying)|transfer(?:s|ring)?|tak(?:e|es|ing)|get(?:s|ting)?|mov(?:e|es|ing)|typ(?:e|es|ing)|fill(?:s|ing)?|belongs?|grab|jot|pull|extract|log|record')}${
    has('invoices?|receipts?|letters?|e?-?mails?|pdfs?|scans?|photos?|forms?|pages?|clipboard|selection')}${has('sheets?|tables?|spreadsheets?|excel|forms?|calendar|lists?|templates?')}`, 'i'),
  section: `carry SOURCE | TARGET   puts values of one document, mail, page or selection into the user's sheet, form, calendar, list or template. It finds them, shows one card and asks by itself. SOURCE and TARGET in the user's words. Never copy such values field by field yourself. End the call after it.`,
  ops: {
    carry: {
      parse(rest) {
        const [from, to, ...more] = rest.split('|').map((s) => s.trim());
        if (!from || !to || more.length) throw new Error('carry needs where it is taken from and where it goes: carry SOURCE | TARGET');
        return { from: from.slice(0, 120), to: to.slice(0, 120) };
      },
      describe: ({ to }) => `Putting it into ${to}`,
      async run(agent, { from, to }, { batch, signal }) {
        if (!agent.carryOver) throw new Error('that is not possible here');
        const got = await agent.carryOver(from, to, signal);
        if (got.failed) throw new Error(got.answer);
        batch.notes.push(got.answer || 'The card is on the page “Carry over”; nothing was written.');
      },
    },
  },
};
