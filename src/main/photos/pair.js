'use strict';
// A strong match for one object can hide the absence of the other in a caption match.
// Check only short pairs. Longer descriptions need the original sentence and its word order.
const LINK = /\s+(?:and|&|plus|with|next to|beside|alongside|near|in front of|behind|under|above|below|on top of|on|in|by|holding|wearing|riding|eating)\s+|,\s+/i;
const OTHER = /\b(?:or|not|nor|no|without|except|of|from|at|to|as|is|are|was|were|that|which|where|it|them|there|this|these|those|me|us)\b/i;
const COLOR = /^(?:black|white|gr[ae]y|red|orange|yellow|green|blue|purple|pink|brown|gold|silver)$/i;
const person = (s) => /^(?:(?:a|an|the|my|our|some) )?(?:someone|somebody|persons?|people|m[ae]n|wom[ae]n|boys?|girls?|child|children|kids?|adults?|babies|baby)$/i.test(s);

function pair(text) {
  const parts = text.replace(/^both /i, '').replace(/ (?:together|side by side)$/i, '').split(LINK);
  if (parts.length !== 2) return null;
  const names = parts.map((s) => s.replace(/^(?:a|an|the|my|our|some)\s+/i, ''));
  if (names.some((s) => !/^[\p{L}'’-]+(?: [\p{L}'’-]+){0,2}$/u.test(s) || OTHER.test(s) || COLOR.test(s))) return null;
  // With several descriptive details the user may be identifying one specific
  // picture. Rephrasing that caption can discard which detail belongs where.
  if (names.join(' ').split(' ').length > 4) return null;
  if (names[0].toLowerCase() === names[1].toLowerCase() || /\b(?:black and white|white and black)\b/i.test(text)) return null;
  return parts;
}

// Different words have different typical scores. Compare each to its own distribution
// across the library, independently of the page or the date and place filters.
function spread(scores) {
  let sum = 0, squares = 0;
  for (const x of scores) sum += x, squares += x * x;
  const mean = sum / scores.length;
  return { mean, sd: Math.sqrt(Math.max(0, squares / scores.length - mean * mean)) };
}

function together(sentence, both, a, b) {
  const joint = spread(sentence), scene = spread(both), left = spread(a), right = spread(b);
  if (Math.min(joint.sd, scene.sd, left.sd, right.sd) < 1e-6) return sentence;
  // Keep the relation in the original sentence and give both subjects a turn
  // at the front. Discount the part explained by the strongest single subject.
  // Weights chosen on separate development images and queries (photos-pairs-holdout.js).
  return sentence.map((x, i) => {
    const single = Math.max(0, (a[i] - left.mean) / left.sd, (b[i] - right.mean) / right.sd);
    const extra = (both[i] - scene.mean) / scene.sd;
    return (x + joint.mean) / 2 + joint.sd * (0.5 * extra - 0.25 * single);
  });
}

module.exports = { pair, together, person };
