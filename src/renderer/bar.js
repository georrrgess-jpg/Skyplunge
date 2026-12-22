// What the bar decides without touching the page: how wide it is, which words
// and suggestions it shows. Kept apart so that it can be tested.

/**
 * The nearest width whose two edges both land on whole pixels at 100, 125, 150 and 175 percent,
 * as a bar with half a pixel at each end looks soft.
 */
export function snapWidth(want, room) {
  const max = Math.max(76, room - 16);
  return room - 8 * Math.ceil((room - Math.min(want, max)) / 8 - 0.999);
}

/** "3¢ this session": quiet, and never more precise than anyone needs. */
export function money(usd) {
  if (!(usd > 0)) return '';
  if (usd < 0.01) return 'under 1¢';
  return usd < 1 ? `${Math.round(usd * 100)}¢` : `$${usd.toFixed(2)}`;
}

/**
 * The cost line under the bar.
 * @param spent { saved } money that shortcuts and reused text have saved, in dollars, if anybody counts it
 */
export function costLine(usd, spent) {
  const cost = money(usd);
  const saved = spent?.saved > 0.005 ? `saved ${money(spent.saved)}` : '';
  return { cost: cost ? `${cost[0].toUpperCase()}${cost.slice(1)} this session` : '', saved };
}

const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();

/**
 * What to offer under the text box: what was typed before, then what suits the program in front, then general ideas.
 * @returns at most `max` of them, only those with every word begun so far
 */
export function suggest(typed, { recent = [], fitting = [], ideas = [], max = 4 } = {}) {
  const words = plain(typed).split(/\s+/).filter(Boolean);
  const seen = new Set([plain(typed)]);
  const out = [];
  for (const s of [...(words.length ? recent : []), ...fitting, ...ideas]) {
    const p = plain(s), have = p.split(' ');
    if (seen.has(p) || !words.every((w) => have.some((h) => h.startsWith(w)))) continue;
    seen.add(p);
    out.push(s);
    if (out.length === max) break;
  }
  return out;
}

/** Jobs that wait behind the one he is doing. */
export const behind = (jobs) => jobs.filter((j) => j.state === 'waiting' || j.state === 'background').length;

/** "Drawing a cat" is drawing, whatever the state is called. */
export const isDrawing = (state, detail) => state === 'drawing' || (state === 'acting' && /^(?:drawing|sketching|painting)\b/i.test(detail || ''));
