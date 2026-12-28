'use strict';
// The one question to the model about a text: which sentences matter for this reader? It gets the sentences with their
// numbers and gives back numbers with a kind, nothing else. What comes back is checked in ./choose.js.
const { isSecret } = require('../memory/secrets');
const { checked, MOST } = require('./choose');

const LETTERS = 90000; // of a text that go along; a book is marked as far as this reaches, and that is said

const INSTRUCTIONS = `You mark sentences for a reader. You get a text as numbered sentences ("h" marks a heading, for orientation only) and perhaps the reader's purpose.
Choose the few sentences that this reader would most regret having missed. Judge by content, not by position:
- main: the central claim, decision or result, or what the reader has to do or gets
- number: an amount, date, deadline or limit that something depends on
- answer: answers the reader's purpose directly; only if there is a purpose
- against: a risk, cost, limit, exception, duty or argument against the main point or against the purpose
In a contract, prefer what binds, costs, ends, renews, limits liability or has to be done within a time. In a paper, prefer what was done, what was found, how sure it is and where it does not hold. In an article, prefer the point and its consequences over scenes and quotes.
Leave out headings, examples, repetitions, definitions that change nothing, and sentences that cannot be understood alone if a better one says the same. Do not favor the beginning.
Return {"marks":[[number,"kind"],...]}, the most important first, each number once. The sentences you return should hold about {share} words together, so that the list can be cut from the end.`;

/** @returns { payload, instructions, sent: how many sentences go along, max } */
function build({ list, words }, { purpose = '', title = '' } = {}) {
  const lines = [];
  let letters = 0;
  for (const s of list) {
    const text = isSecret(s.text) ? '[left out]' : s.text;
    if (letters + text.length > LETTERS) break;
    letters += text.length + 6;
    lines.push(`${s.n}${s.head ? ' h' : ''} ${text}`);
  }
  const share = Math.max(40, Math.round(words * MOST * 1.3 * lines.length / list.length));
  return { payload: { ...(title && { title: title.slice(0, 200) }), ...(purpose && { purpose }), sentences: lines }, instructions: INSTRUCTIONS.replace('{share}', share), sent: lines.length, max: Math.min(9000, 2200 + Math.round(list.length * 1.5)) };
}

/** @param ask (instructions, payload, signal, max) => what the model said, as JSON  @returns { ranked, sent } */
async function request(cut, about, ask, signal) {
  const { payload, instructions, sent, max } = build(cut, about);
  const ranked = checked(await ask(instructions, payload, signal, max), cut.list, about).filter((m) => m.n <= sent && !isSecret(cut.list[m.n - 1].text));
  if (!ranked.length) throw Error('Nothing usable came back.');
  return { ranked, sent };
}

module.exports = { build, request, LETTERS };
