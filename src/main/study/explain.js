'use strict';
// "Why?": one card explained in a few sentences, with an example, something to remember it by and a small drawing where that
// helps. It is asked for once and stays with the card.
const { plain } = require('../learn/words');

const BRIEF = `You explain one study card to somebody who is learning, so that it makes sense and stays.
Reply with {"why":"","example":"","hook":"","doubt":"","figure":null}.
- why: 2 to 4 short sentences: the reason or the mechanism behind the answer, in plain words. A term that a beginner may not know is explained in passing. Do not just say the answer again.
- example: one concrete case from daily life, or a small worked case with numbers, in 1 or 2 sentences.
- hook: one line to remember it by: a picture in the mind, a contrast, a play on words. "" when nothing good comes to mind.
- doubt: "" as a rule. When the answer on the card is wrong or disputed, one sentence that says so.
- figure: null, or a small drawing when that shows it better than words: {"kind":"","title":"","lines":[""]}, 2 to 7 lines.
  flow: "Sun -> Leaf: light". cycle, steps, timeline, layers: one part in each line, "1789: The Bastille falls" in a timeline. bar: "Jupiter: 143". table: "Name | first | second", the head first. venn: "Left: only here", "Both: shared". formula: the formula in the first line.
- Formulas stand between two $, such as $v = s/t$. Write in the language of the card.`;

/** What may stay of what the model gave. @param draws whether a drawing can be made of it, see learn.figure */
function checked(got, draws = () => true) {
  const words = (v, most) => (typeof v === 'string' ? v.replace(/[ \t]+/g, ' ').trim().slice(0, most) : '');
  const why = words(got?.why, 900);
  if (why.length < 15) return null;
  const f = got.figure, figure = f && typeof f === 'object' && Array.isArray(f.lines) && f.lines.length > (f.kind === 'formula' ? 0 : 1) && f.lines.every((l) => typeof l === 'string') ? { kind: words(f.kind, 20), title: words(f.title, 120), lines: f.lines.slice(0, 12) } : null;
  return { why, example: words(got.example, 500), hook: words(got.hook, 300), doubt: words(got.doubt, 300), figure: figure && draws(figure) ? figure : null };
}

async function explain(once, card, { signal, draws } = {}) {
  const material = { question: card.q, answer: [card.a, ...card.also].join('; '), ...(card.from && { [card.general ? 'fact' : 'their notes']: card.from }) };
  return checked(await once.data(BRIEF, material, 'Explain this card.', { signal }), draws);
}

const end = (s) => (/[.!?…]$/.test(s) ? s : `${s}.`);
/** As it is told. */
const told = (w) => [w.doubt, w.why, w.example, w.hook && `To remember it: ${w.hook}`].filter(Boolean).map((s) => end(s.trim())).join(' ');
/** What goes to the board for a whole explanation with drawings. */
const forBoard = (card) => `Explain with drawings: ${end(plain(card.q))} The answer is ${end(plain(card.a))}`;

module.exports = { explain, checked, told, forBoard };
