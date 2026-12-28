'use strict';
// Compares what a program shows with what was typed into it. Programs make other quotes, dashes and
// spaces of what is typed, and that is no mistake; another word is one, and so are letters that never arrived.

const NOTHING = /[\s\u00ad\u200b-\u200d\u2060\ufeff\ufffc•◦▪]/;
const ALIKE = { '‘': "'", '’': "'", '‚': "'", '‛': "'", '“': '"', '”': '"', '„': '"', '‟': '"', '«': '"', '»': '"', '‐': '-', '‑': '-', '–': '-', '—': '-', '−': '-', '…': '...' };
const NEAR = 40; // letters that are enough to know a place by
const LINE = 6; // a line of its own is enough to go by from here on

/** The letters that count, and where each of them stands in the text. */
function mapped(text) {
  let out = '';
  const at = [], chars = Array.from(String(text || ''));
  for (let i = 0, k = 0; k < chars.length; i += chars[k++].length) {
    if (NOTHING.test(chars[k])) continue;
    const c = ALIKE[chars[k]] || chars[k];
    // A dash may have been two of them before the program joined them.
    if (c === '-' && out.endsWith('-')) continue;
    out += c;
    for (let j = 0; j < c.length; j++) at.push(i);
  }
  return { out, at };
}
/** Only the letters that count, in one spelling: accents may be one sign or two. */
const bare = (text) => mapped(String(text || '').normalize('NFC')).out;

/** The same with one space wherever there are some, but for those that the program puts before a question mark by itself. */
const spaced = (text) => String(text || '').replace(/[\u00a0\u202f]+(?=[?!:;»%])|(?<=«)[\u00a0\u202f]+/g, '').split(/\s+/).map(bare).join(' ');

/** The end of a text by which its place is known: its last line, or more when that is short. */
function mark(standing) {
  const line = bare(standing.slice(standing.lastIndexOf('\n') + 1));
  return (line.length >= LINE ? line : bare(standing)).slice(-NEAR);
}

/** Whether what stands before the cursor ends in what was typed; null when that is too little to tell. */
function fits(seen, standing) {
  const want = mark(standing.slice(-300));
  return want.length < 3 ? null : bare(seen).endsWith(want);
}

const graphemes = (() => {
  let made = null;
  return (text) => [...(made ||= new Intl.Segmenter('en', { granularity: 'grapheme' })).segment(text)].map((s) => s.segment);
})();

/**
 * What has to be done at the end of the text so that it is as it was typed.
 * @param seen what stands before the cursor  @param standing what should  @param room so many letters more than that may stand there
 * @returns { cut: how many letters go, put: what is typed then, was: what stood there }, or null when this is another place
 */
function mending(seen, standing, room = 24) {
  const want = mapped(standing.slice(-200).normalize('NFC')), have = mapped(String(seen).normalize('NFC'));
  const whole = standing.slice(-200).normalize('NFC'), shown = String(seen).normalize('NFC');
  const E = want.out, H = have.out;
  // All that fits() goes by has to be the same up to there, or a word further back would be missed.
  for (let k = 0; k <= Math.min(70, E.length - 4); k++) {
    const known = E.slice(Math.max(0, Math.min(E.length - NEAR, E.length - k - 14)), E.length - k);
    if (known.length < 8 && E.length > 20) break;
    const j = H.lastIndexOf(known);
    if (j < 0 || H.length - j - known.length > k + room) continue;
    // Right behind the last letter that both have.
    const from = (m, i, text) => (i < 0 ? 0 : m.at[i] + Array.from(text.slice(m.at[i]))[0].length);
    const was = shown.slice(from(have, j + known.length - 1, shown)), put = whole.slice(from(want, E.length - k - 1, whole));
    return { cut: graphemes(was.replace(/\r\n?/g, '\n')).length, put, was };
  }
  return null;
}

/**
 * How much at the end of a text is what stands there for `gone`: { letters, raw }, or null when it cannot be told.
 * @param keep the text before it
 */
function cutBack(text, keep, gone) {
  const H = mapped(text), known = bare(keep.slice(-200)).slice(-18), size = bare(gone).length, near = (n) => Math.abs(n - size) <= 6 + size * 0.1;
  if (known.length < 4) return near(H.out.length) ? { letters: graphemes(text.trimStart()).length, raw: text.trimStart().length } : null;
  let best = -1;
  for (let j = H.out.indexOf(known); j >= 0; j = H.out.indexOf(known, j + 1)) if (best < 0 || Math.abs(H.out.length - j - known.length - size) < Math.abs(H.out.length - best - known.length - size)) best = j;
  if (best < 0 || !near(H.out.length - best - known.length)) return null;
  const last = H.at[best + known.length - 1], from = last + Array.from(text.slice(last))[0].length;
  // The spaces between the two belong to what stays, as many as it has.
  const spaces = /^\s*/.exec(text.slice(from))[0].length, own = /\s*$/.exec(keep)[0].length, raw = text.length - from - Math.min(spaces, own);
  return { letters: graphemes(text.slice(text.length - raw)).length, raw };
}

/**
 * Where two texts differ, word by word.
 * @returns [{ want, have, before, after, whole }] with the words around each place in its line, or null when they are too far apart to say.
 *   `whole` when it is all in one line, so that it can be looked for
 */
function differences(want, have, most = 40) {
  const words = (t) => (String(t).replace(/[\u00a0\u202f]+(?=[?!:;»%])|(?<=«)[\u00a0\u202f]+/g, '').split(/\r\n?|\n|\v/).flatMap((l, line) => (l.match(/\S+/g) || []).map((raw) => ({ raw, line, bare: bare(raw) })))).filter((w) => w.bare);
  const a = words(want), b = words(have), out = [];
  const same = (i, j, n) => {
    for (let k = 0; k < n; k++) {
      const x = a[i + k], y = b[j + k];
      if (!x && !y) return true;
      if (!x || !y || x.bare !== y.bare) return false;
    }
    return true;
  };
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].bare === b[j].bare) {
      i++;
      j++;
      continue;
    }
    // The program counts its lists itself.
    if (b[j] && /^\d{1,3}[.)]$/.test(b[j].bare) && same(i, j + 1, 2)) {
      j++;
      continue;
    }
    let found = null;
    for (let sum = 1; sum <= 60 && !found; sum++) for (let x = Math.min(sum, a.length - i); x >= 0 && !found; x--) {
      const y = sum - x;
      if (y <= b.length - j && same(i + x, j + y, 3)) found = [x, y];
    }
    if (!found) return null;
    const [x, y] = found, here = (b[j] || b[j - 1])?.line, text = (list, from, to, only) => list.slice(Math.max(0, from), to).filter((w) => !only || w.line === here).map((w) => w.raw).join(' ');
    const lines = (list) => new Set(list.map((w) => w.line)).size;
    out.push({ want: text(a, i, i + x), have: text(b, j, j + y), before: text(b, j - 9, j, true), after: text(b, j + y, j + y + 9, true), whole: lines(a.slice(i, i + x)) < 2 && lines(b.slice(j, j + y)) < 2 });
    if (out.length > most) return null;
    i += x;
    j += y;
  }
  return out;
}

module.exports = { bare, spaced, fits, mending, cutBack, differences, graphemes };
