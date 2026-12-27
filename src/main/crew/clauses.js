'use strict';
// Quoted words belong to the requested text. A comma, "and" or a command inside them cannot start a job.
// An unfinished quote protects the rest of the line too, including on a partial voice transcript.
const QUOTED = /"(?:\\.|[^"\\])*(?:"|\\?$)|“[^”]*(?:”|$)|«[^»]*(?:»|$)|`[^`]*(?:`|$)|(?<![\p{L}\p{N}])['‘](?:[^'’]|['’](?=[\p{L}\p{N}]))*(?:['’]|$)/gsu;
const unquoted = (text) => text.replace(QUOTED, (s) => '_'.repeat(s.length));

/** As split(), with the separator captured so the original words can be recovered by position. */
function clauses(text, separator) {
  const plain = unquoted(text), parts = plain.split(separator);
  if (plain === text) return parts;
  let offset = 0;
  return parts.map((p) => {
    const start = offset;
    offset += p.length;
    return text.slice(start, offset);
  });
}

module.exports = { clauses, unquoted };
