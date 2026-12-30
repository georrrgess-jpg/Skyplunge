'use strict';
// A second look at a solid part as an engineer who prints and builds things: what can be measured was measured while it was
// made (../../craft/shape/checks.js); here it is held against the wish itself.
const NUMBER = /(\d+(?:[.,]\d+)?)\s*(mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?|inch(?:es)?|in\b|")/gi;
/** "5 mm taller", "move the hole by 3 mm": a difference, which stands nowhere in what comes of it. */
const N = `\\d+(?:[.,]\\d+)?\\s*(?:mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?|inch(?:es)?|in\\b|")`;
const DIFFERENCE = new RegExp(`${N}\\s*(?:taller|higher|wider|longer|deeper|thicker|thinner|shorter|narrower|lower|bigger|larger|smaller|more|less|further|farther|closer)\\b|\\b(?!(?:mm|cm|in|inch|inches|millimet\\w+|centimet\\w+)\\b)[a-z]+ by ${N}`, 'gi');
const MM = (n, u) => Number(n.replace(',', '.')) * (/^(?:cm|centi)/i.test(u) ? 10 : /^(?:in|")/i.test(u) ? 25.4 : 1);

/** The sizes that the wish names, in mm. “80 x 50 x 30 mm” are three. */
function sizes(text) {
  const all = String(text).replace(DIFFERENCE, ' ').replace(/(\d+(?:[.,]\d+)?)\s*(?:x|×|by)\s*(\d+(?:[.,]\d+)?)(?:\s*(?:x|×|by)\s*(\d+(?:[.,]\d+)?))?\s*(mm|cm|inch(?:es)?)/gi, (_, a, b, c, u) => [a, b, c].filter(Boolean).map((v) => `${v} ${u}`).join(' , '));
  return [...all.matchAll(NUMBER)].map((m) => ({ said: m[0], mm: MM(m[1], m[2]) }));
}

function measure({ request = '', made, source = '' }) {
  const out = [...(made.found || [])], box = (String(made.facts?.size || '').match(/[\d.]+/g) || []).map(Number), numbers = (source.replace(/\/\/[^\n]*/g, '').match(/\d+(?:\.\d+)?/g) || []).map(Number);
  // A size that they named has to be somewhere: in the source, or as a side of the whole.
  for (const { said, mm } of sizes(request)) if (![...box, ...numbers].some((v) => Math.abs(v - mm) <= Math.max(0.3, mm * 0.012) || Math.abs(v * 2 - mm) < 0.02)) out.push({ what: `they asked for ${said}, and that number is nowhere in it`, fix: 'Use it as a named value at the top', grave: true });
  const names = (source.match(/^\s*\$?\w+\s*=/gm) || []).length;
  if (!names && source.length > 500) out.push({ what: 'no measure has a name', fix: 'Put the sizes at the top as named values, so that they can be changed' });
  if (/\blid\b|\b(?:with|and) (?:an? |its |the )?(?:\w+ )?(?:cap|cover)\b/i.test(request) && !/\bno (?:lid|cap|cover)|without (?:a )?(?:lid|cap|cover)/i.test(request) && made.facts && !made.facts.parts) out.push({ what: 'they asked for a lid, and it is all one piece', fix: 'Make part("box") and part("lid"), each in its place', grave: true });
  return out;
}

const rubric = `Judge it as a mechanical engineer who will print it tonight and use it tomorrow. The first picture is the thing from all sides with its measures and a cut through its middle from front to back, cut faces pale, the second how it lies on the printer and from below; red needs support.
1. Does it do its job? Go through using it step by step: does the phone, cable, screw, hand or tool really fit, is the opening on the right side, does a stand keep from tipping, can the screwdriver reach the screw?
2. Every wish is in it: sizes, number of holes, words, parts. Words can be read from the side that is seen, are not mirrored and touch nothing.
3. Strength: walls 1.6 to 3 mm, ribs or fillets where something is loaded, no thin necks, layers not pulled apart by the load.
4. Printing: a flat face on the bed, no support that a better design would save, play between parts of 0.2 to 0.4 mm. Not for a laser: there each plate has to be flat, and its tabs fill their slots.
5. Looks: edges that hands touch are rounded, things are centred and in line, nothing pokes out by a millimetre, proportions of a product one would buy.
7 is a usable first try, 9 is something an expert would publish.`;

module.exports = { measure, rubric, sizes };
