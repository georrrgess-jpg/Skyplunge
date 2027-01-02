'use strict';
// A row of things for a list, with what they take back while they say it: "eggs, no forget the eggs, butter" is butter.
// Words of a correction never stand on a list. Where it is not clear what was taken back, nothing is written down, and
// the sentence goes on to whoever can ask.
const HINT = /\b(?:forget|scrap|scratch|skip|drop|lose|never ?mind|leave|take|no(?:pe)?|not|don't|wait|actually|hang on|hold on|sorry|i mean|rather)\b/i;
// What is taken back begins a clause of its own; "no" and "not" in the middle of a name ("no-sugar cola") are part of it.
const CUT = /\s*[,;.]\s*(?:and\s+(?=\S))?|\s+(?=(?:oh |and |but )?(?:no[, ]+(?:wait|actually|sorry|not|hang on|hold on|forget|scrap|scratch|skip|drop|i mean)|no wait|wait no|actually (?:no|not|forget|scrap|scratch|skip|drop)|scratch that|scrap that|never ?mind|i mean|and not|but not)\b)/i;
const FILLS = /^(?:(oh|and|but|so|um+|uh+|hm+|please)|(no|nope|wait|actually|sorry|hang on|hold on|i mean(?:t)?|rather))(?=$|[\s,])[\s,]*/i;
const AWAY = /^(?:forget(?: about)?|scrap|scratch|skip|drop|lose|never ?mind(?: about)?|leave(?: out| off)?|take (?:off|out)|take(?= .+ (?:off|out)$)|(?:(?:we|i) )?(?:don't|do not) (?:need|want|add)) (?:the |any |my )?(.+?)(?: (?:out|off|again|after all|any ?more|then))*$/i;
const MORE = /^(?:add|put|get|make (?:it|that)|have)(?: also)? (?=\S)/i;
const words = (s) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !/^(?:the|a|an|some|my|any|of)$/.test(w)).map((w) => w.replace(/(?<=\w{3})s$/, ''));
const same = (a, b) => words(a).join(' ') === words(b).join(' ');

/** The clauses of it. */
const cut = (said) => said.split(CUT).filter((c) => c?.trim());
/** Whether something is taken back in there. */
const corrects = (said) => HINT.test(said) && cut(said).map((c) => c.trim().replace(/^(?:(?:oh|and|but|so|um+|uh+|hm+|please)[\s,]+)+(?=\S)/i, '')).some((c, i) => FILLS.exec(c)?.[2] || /^(?:and |but )?not\b/i.test(c) || (i && AWAY.test(c)));

/** @param things(words) cuts a plain row  @returns what goes on the list, or null when that is not certain */
function amended(said, things) {
  if (!corrects(said)) return things(said);
  const list = [];
  let open = false; // a "no" was said, and what it takes back is not known yet
  for (const clause of cut(said)) {
    let c = clause.trim(), fixed = false, m;
    // "No eggs", without a stop behind the "no": the eggs are off again when they were on it. Else it is "no butter" or "no, butter", and that is not to be heard.
    const none = /^(?:and |but |oh )?no (?!(?:wait|actually|sorry|not|no|hang on|hold on|forget|scrap|scratch|skip|drop|leave|take|i mean|make|add|put|never)\b)(?:more )?(\S.*)$/i.exec(c);
    if (none) {
      const at = list.findIndex((i) => same(i, none[1]));
      if (at < 0) return null;
      list.splice(at, 1);
      continue;
    }
    while ((m = FILLS.exec(c))) fixed ||= !!m[2], c = c.slice(m[0].length);
    if (!c) { open ||= fixed; continue; }
    fixed ||= open;
    open = false;
    const not = /^not (?:the |any )?(.+)$/i.exec(c), away = not || (list.length || fixed ? AWAY.exec(c) : null);
    if (away) {
      const x = away[1];
      if (/^(?:that|it|this|the last(?: one)?|last one|that one)$/i.test(x)) { if (!list.length) return null; list.pop(); continue; }
      const gone = things(x);
      for (const g of gone) {
        // “Bread and butter, no, not the butter”: what was taken for one thing is two.
        const pair = list.findIndex((i) => / and /i.test(i) && i.split(/ and /i).some((half) => same(half, g)));
        if (pair >= 0) { const rest = things(list[pair].split(/ and /i).filter((half) => !same(half, g)).join(', ')); list.splice(pair, 1, ...rest); continue; }
        const exact = list.filter((i) => same(i, g)), part = exact.length || not ? exact : list.filter((i) => words(g).every((w) => words(i).includes(w)));
        if (part.length === 1) list.splice(list.indexOf(part[0]), 1);
        else if (part.length || !not) return null; // it may stand on the list already, or is no thing at all
      }
      if (!gone.length) return null;
      continue;
    }
    if (fixed && MORE.test(c) && !/^make/i.test(c) && list.length) return null; // "eggs, no, add butter": in place of them, or as well?
    const more = things(c.replace(MORE, ''));
    if (!more.length || more.some((t) => /^(?:(?:no|not|forget|scrap|scratch)\b|(?:to|on|onto|in) (?:my|the|our)\b)/i.test(t))) return null;
    if (fixed && list.length) {
      // "Milk, no wait, oat milk": in the place of the only one, or of the one it shares a word with.
      const old = list.length === 1 ? list : list.filter((i) => more.length === 1 && words(i).some((w) => words(more[0]).includes(w)));
      if (old.length !== 1 || more.length !== 1) return null;
      list.splice(list.indexOf(old[0]), 1, more[0]);
    } else list.push(...more);
  }
  return list.length && !open ? list : null;
}

module.exports = { amended, corrects };
