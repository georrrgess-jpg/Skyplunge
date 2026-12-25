'use strict';
// The question at the end of an explanation, as the model writes it in one line:
//
//   | ask What makes the gas hot? | *being squeezed | the outside air | why: its molecules are pushed together
//   | ask Why is it called a pump? | it moves heat uphill | why: ...        one answer: an open question
//
// What is chosen is marked here. An answer in their own words is judged by ../study/grading.js, which says so when it can't tell.
const { judge } = require('../study/grading');

const LETTERS = 'ABCD', MOST = 4;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const tidy = (s) => String(s).replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const plain = (s) => tidy(s).toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}%°'.,/-]+/gu, ' ').replace(/[.,\s]+$/, '').replace(/^(?:the|a|an|it's|it is|its|because|by|being) /, '').trim();

/** The same order each time for the same question, and the right one is not always the first. */
function mixed(list, seed) {
  let n = 7;
  for (const c of seed) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return list.map((x, i) => [((n ^ (i * 2654435761)) * 48271) >>> 0, x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
}

/** @returns { q, options: [], right: which of them, answer, why } or null; without options it is an open question */
function readAsk(line) {
  const text = String(line), end = text.indexOf('?');
  if (end < 4) return null;
  const q = tidy(text.slice(0, end + 1)), rest = text.slice(end + 1);
  const pieces = (/\n/.test(rest) ? rest.split('\n') : rest.split(/\s*\|\s*/)).map((s) => s.trim()).filter(Boolean);
  let why = '';
  const all = [];
  for (const p of pieces) {
    const reason = /^why\b\s*:?\s*(\S.*)$/i.exec(p);
    if (reason) why = tidy(reason[1]);
    else {
      const marked = /^\s*(?:[-•]\s*)?(?:\*(?!\*)|=|✓)\s*(\S.*)$/.exec(p) || /^(\S.*?)\s*(?:\*|✓|\((?:right|correct)\))$/i.exec(p);
      const words = tidy((marked ? marked[1] : p).replace(/^[-•]\s*/, '').replace(/^[A-Da-d][.)]\s+/, ''));
      if (words) all.push({ words, right: !!marked });
    }
  }
  if (!all.length) return null;
  const right = all.filter((a) => a.right), good = right[0] || (all.length === 1 ? all[0] : null);
  // Nobody may be told that they are wrong when it is not certain what is right.
  if (!good || right.length > 1) return null;
  const others = all.filter((a) => a !== good && plain(a.words) !== plain(good.words)).slice(0, MOST - 1);
  why = why && cap(why).replace(/([^.!?…])$/, '$1.');
  if (!others.length) return { q, options: [], right: -1, answer: good.words, why };
  const options = mixed([good, ...others], q).map((a) => cap(a.words));
  return { q, options, right: options.indexOf(cap(good.words)), answer: cap(good.words), why };
}

// As they come from the microphone: a letter alone is often written as the word that sounds like it.
const SOUNDS = { a: 0, hey: 0, eh: 0, ay: 0, b: 1, be: 1, bee: 1, c: 2, see: 2, sea: 2, d: 3, dee: 3, de: 3 };
const COUNTS = { 1: 0, one: 0, first: 0, top: 0, 2: 1, two: 1, second: 1, 3: 2, three: 2, third: 2, 4: 3, four: 3, fourth: 3 };
const LEAD = /^(?:(?:(?:i (?:think|guess|believe|say|would say|'d say|choose|pick|go (?:for|with)|would go (?:for|with))|i'd (?:say|go (?:for|with)|pick)|i'll (?:take|go (?:for|with)|say)|it's|it is|that's|that would be|it must be|must be|is it|maybe|probably|perhaps|definitely|um+|uh+|hmm+|so|well|oh|the answer is|my answer is|let me say|let's say|answer|option|letter|number|choice)[\s,]+)+)/;

const ORDER = /^(?:please )?(?:open|close|play|pause|stop|start|show|send|write|type|search|find|look|go|make|create|set|turn|call|remind|add|delete|move|copy|paste|click|press|scroll|put|take|save|read|tell|give|check|mute|remove|rename|print|book|buy|order|what|why|how|who|when|where|can|could|will|would|do|does|did|is|are)\b/;
const NOT = /\b(?:not|no|never|none|isn't|aren't|don't|doesn't|neither)\b/i;

/**
 * Which of the options they mean: "B", "bee", "the second one", "I think it's the outside air".
 * @returns its number, or -1 when it can't be told
 */
function optionIn(said, options) {
  const t = tidy(said).toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+$/, '').trim(), bare = t.replace(LEAD, '').trim();
  const letter = SOUNDS[bare.replace(/\W+$/, '')];
  if (letter !== undefined && letter < options.length) return letter;
  const last = /^(?:the )?last(?: one| option| answer)?$/.test(bare), nth = last ? options.length - 1 : COUNTS[/^(?:the |number )?(\w+)(?: one| option| answer)?$/.exec(bare)?.[1]];
  const own = options.map(plain), want = plain(bare) || plain(t);
  const same = own.indexOf(want);
  if (same >= 0) return same;
  if (nth !== undefined && nth < options.length) return nth;
  // By a word or two of it only where it is plainly an answer: "close the window" and "not the outside air" are none.
  if (want.length < 3 || ORDER.test(bare) || (NOT.test(bare) && !options.some((o) => NOT.test(o)))) return -1;
  const words = new Set(want.split(' ').filter((w) => w.length > 2)), hits = own.map((o) => {
    const has = o.split(' ').filter((w) => w.length > 2);
    return has.length ? has.filter((w) => words.has(w)).length / has.length : 0;
  });
  const best = Math.max(...hits), only = hits.filter((h) => h === best).length === 1;
  return best >= 0.6 && only && Math.max(...hits.filter((h) => h !== best), 0) < best - 0.3 ? hits.indexOf(best) : -1;
}

/** @returns 'right' | 'wrong' | 'almost' | 'unsure' */
function markOpen(ask, said) {
  const got = judge({ q: ask.q, a: ask.answer }, String(said), { spoken: true });
  return got === 'spelled' ? 'right' : got;
}

module.exports = { readAsk, optionIn, markOpen, LETTERS };
