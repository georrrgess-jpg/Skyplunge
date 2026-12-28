'use strict';
// A text that he reads for the second time, whole or in part: the menu and the foot of a site are on each of its pages, and a
// list that he looks at again has mostly the same lines. What he has read in this conversation is still before him, so those lines
// are not sent to the model once more; it is told how many there are and where it has them from.
const { textTokens } = require('../sight');
const { short } = require('../outline');

const RUN = 3, WORTH = 60; // so many lines in a row, and so many tokens; fewer are sent as they are
const MOST = 4000; // lines kept

/**
 * @param seen a Map of the lines that he has been given, with the title of the window they were in; what is new is added
 * @param piece the text  @param title of its window
 * @returns the pieces to send: { text } or { again: how many lines, from: title, letters }
 */
function once(seen, piece, title) {
  const lines = piece.split('\n'), known = lines.map((l) => l.trim()).map((l) => (l ? seen.get(l) : undefined)), out = [];
  const add = (text) => (out.at(-1)?.text !== undefined ? (out.at(-1).text += `\n${text}`) : out.push({ text }));
  for (let i = 0; i < lines.length; ) {
    let end = i;
    // An empty line goes with those around it.
    while (end < lines.length && (known[end] !== undefined || (!lines[end].trim() && end > i))) end++;
    const run = lines.slice(i, end), full = run.filter((l) => l.trim());
    if (full.length >= RUN && textTokens(run.join('\n')) >= WORTH) out.push({ again: full.length, from: known[i] ?? '' });
    else if (end > i) add(run.join('\n'));
    else add(lines[end++]);
    i = end;
  }
  for (const l of lines.map((x) => x.trim())) if (l && !seen.has(l) && seen.size < MOST) seen.set(l, title);
  return out;
}

/** The text as the model gets it, between its marks. */
function told(agent, piece, tame) {
  const parts = once((agent.readBefore ||= new Map()), piece, agent.input.foregroundTitle?.() || 'the same window');
  return parts.map((p) => (p.again ? `[${p.again} lines, word for word as in “${tame(short(p.from, 60))}” above]` : `<<<\n${tame(p.text)}\n>>>`)).join('\n');
}

module.exports = { once, told };
