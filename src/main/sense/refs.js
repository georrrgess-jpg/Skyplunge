'use strict';
// "The other one", "not that window", "the one from before": which of the open windows is meant, and how sure that is. Worked
// out from what is open, before anybody is asked. Where one thing fits, it is that one. Where several do, he takes the
// likeliest and says so; only when the wrong one could not be brought back does he ask, with one short question.
const { isPrivate } = require('../hearing');

const OTHER = /\b(?:the |my )?other (?:(?<what>[\p{L}\d][\p{L}\d+. -]{0,24}?) )?(?<kind>one|window|document|doc|file|tab|sheet|project|drawing|page|picture|photo|version)\b(?!s)/iu, ALONE = /(?:^|[\s,])the other(?=$|[,.!?]|\s+(?:and|instead|please)\b)/i;
/** What cannot simply be taken back with the wrong one. */
const COSTS = /\b(?:close|quit|kill|end|delete|remove|bin|trash|erase|discard|overwrite|replace|send|submit|publish|post|share|forward|reply|mail|print|pay|buy|order|cancel|merge|push|deploy|uninstall)\b/i;
const CLOSED = /\b(?:don'?t|do not|never|not|without) (?:\w+ )?$/i;

const nameOf = (title) => String(title || '').split(/\s[-–—|]\s/)[0].trim().slice(0, 60);
const programOf = (w) => String(w.exe || title(w).split(/\s[-–—|]\s/).at(-1) || '').toLowerCase().replace(/\.exe$/, '');
const title = (w) => String(w.title || '');

/**
 * @param windows as listWindows() gives them, front to back
 * @returns { words, to, likely: [names], sure } or null when nothing in it points to another window
 */
function pointsTo(text, windows = []) {
  const said = String(text || '').replace(/[‘’]/g, "'"), m = OTHER.exec(said) || ALONE.exec(said);
  if (!m) return null;
  const open = windows.filter((w) => title(w) && !isPrivate(title(w))), front = open.find((w) => w.front) || open[0], kind = (m.groups?.kind || 'one').toLowerCase(), what = (m.groups?.what || '').toLowerCase().trim();
  if (!front || /\b(?:tab|page|slide|cell|row|column|line|layer|track|photo|picture|button|link)s?\b/i.test(said)) return null; // something in the window, which only the screen can tell
  const rest = open.filter((w) => w !== front);
  // "The other Ableton window", or one of the same program as what is in front; and only then any other at all.
  const named = what && rest.filter((w) => title(w).toLowerCase().includes(what)), same = rest.filter((w) => programOf(w) === programOf(front));
  if (what && !named.length) return null;
  const fit = named?.length ? named : same.length ? same : kind === 'window' || rest.length === 1 ? rest : [];
  if (!fit.length) return null;
  const names = [...new Set(fit.map((w) => nameOf(title(w))))];
  return { words: m[0].trim().replace(/^[,\s]+/, ''), to: names[0], likely: names, sure: names.length === 1 };
}

/** Whether the wrong one would cost them something. */
function costs(text) {
  const said = text.replace(/[‘’]/g, "'");
  return [...said.matchAll(new RegExp(COSTS.source, 'gi'))].some((m) => !CLOSED.test(said.slice(0, m.index)));
}

/** The sentence with the name in the place of "the other one", for what can be done here; null when it is not certain. */
function spelled(text, windows) {
  const p = pointsTo(text, windows);
  return p?.sure ? text.replace(p.words, p.to) : null;
}

// Words in titles that name no document of their own, and kinds that somebody may well mean in general.
const PLAIN = /^(?:the|a|an|and|of|for|to|in|on|my|new|untitled|document|dokument|book|presentation|copy|final|draft|version|page|tab|home|start|inbox|window|file|files|folder|calendar|settings|mail|google|microsoft|chrome|edge|firefox|word|excel|\d+)$/i;
/**
 * "Print the speech", with the report in front and the speech behind it: the open document that they name, which is not the one
 * in front. Easily taken for what is in front, as the rest of the sentence ("the title", "the font") fits that as well.
 * @returns { words, to, front } or null
 */
function namedBehind(text, windows = []) {
  const said = String(text || '').replace(/[‘’]/g, "'").toLowerCase(), open = windows.filter((w) => title(w) && !isPrivate(title(w))), front = open.find((w) => w.front) || open[0];
  const files = open.map((w) => ({ w, words: /\.\w{2,5}(?:\s|$)|\s[-–—]\s(?:word|excel|powerpoint|writer|calc|impress|google docs|google sheets|google slides|notepad|paint)\b/i.test(title(w)) ? nameOf(title(w)).replace(/\.\w{2,5}$/, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 2 && !PLAIN.test(x)) : [] }));
  const own = (f) => f.words.filter((x) => !files.some((o) => o !== f && o.words.includes(x)));
  // "The speech", "my speech", "in both speech and report" is left to him.
  const hit = files.filter((f) => f.w !== front).map((f) => ({ f, word: own(f).find((x) => new RegExp(`\\b(?:the|my|our|that) (?:\\p{L}+ )?${x}\\b`, 'u').test(said)) })).filter((x) => x.word);
  return front && hit.length === 1 ? { words: `the ${hit[0].word}`, to: nameOf(title(hit[0].f.w)), front: nameOf(title(front)) } : null;
}

/** A title is somebody else's words: it stays within its quotes and in its line. */
const quoted = (s) => `“${String(s).replace(/[“”"`\x00-\x1f]+/g, ' ').trim()}”`;
/** One line for the model, or nothing: only when something points elsewhere, and he could take it for the wrong one. */
function lineOf(text, windows) {
  const p = pointsTo(text, windows);
  if (!p) {
    const n = namedBehind(text, windows);
    return n ? `“${n.words}” is ${quoted(n.to)}, open behind ${quoted(n.front)}, which is in front. \`focus\` it for what is about it` : '';
  }
  if (p.sure) return `By “${p.words}” they mean ${quoted(p.to)}, not what is in front`;
  const some = p.likely.slice(0, 3).map(quoted).join(', ');
  return costs(text) ? `“${p.words}” may be ${some}. A wrong guess here cannot be taken back: unless the screen or what was said tells, ask which, in one short question` : `“${p.words}” may be ${some}. Take the likeliest and say in a few words which it was; no question`;
}

module.exports = { pointsTo, namedBehind, spelled, lineOf, costs };
