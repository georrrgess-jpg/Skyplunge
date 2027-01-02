// Which words of two sentences differ, so that the card can mark them in both: the longest row of words that stands in the
// one as in the other stays, the rest is old or new. Pure, for the card and its tests.
const MOST = 400; // words of a sentence; beyond that all of it counts as another
const WORD = /[\p{L}\p{M}][\p{L}\p{M}\p{N}'’-]*|\p{N}+(?:[.,:]\p{N}+)*|[^\s\p{L}\p{N}]/gu;
const THIN = /^(?:[^\p{L}\p{N}]|\p{L}{1,3})$/u; // alone between two changed words, such a word only makes it restless

/** @returns [[text, changed], ...], the spaces included, which together are the sentence again */
function pieces(text, words, same) {
  const out = [];
  let at = 0;
  const add = (s, on) => {
    if (!s) return;
    const last = out.at(-1);
    if (last && last[1] === on) last[0] += s;
    else out.push([s, on]);
  };
  words.forEach(([from, to], i) => {
    const gap = text.slice(at, from);
    add(gap, !!i && !same[i] && !same[i - 1]); // the space between two marked words is marked with them
    add(text.slice(from, to), !same[i]);
    at = to;
  });
  add(text.slice(at), false);
  return out;
}

export function differs(was, is) {
  const cut = (t) => [...t.matchAll(WORD)].map((m) => [m.index, m.index + m[0].length]), a = cut(was), b = cut(is);
  const say = (t, [x, y]) => t.slice(x, y).replace(/’/g, "'"), A = a.map((w) => say(was, w)), B = b.map((w) => say(is, w));
  const sa = Array(a.length).fill(false), sb = Array(b.length).fill(false);
  if (a.length <= MOST && b.length <= MOST) {
    const n = a.length, m = b.length, len = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) len[i][j] = A[i] === B[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
    const met = [];
    for (let i = 0, j = 0; i < n && j < m;) {
      if (A[i] === B[j]) met.push([i++, j++]);
      else if (len[i + 1][j] >= len[i][j + 1]) i++;
      else j++;
    }
    for (const [i, j] of met) sa[i] = sb[j] = true;
    for (const [i, j] of met) if (THIN.test(A[i]) && i && j && i < n - 1 && j < m - 1 && !sa[i - 1] && !sa[i + 1] && !sb[j - 1] && !sb[j + 1]) sa[i] = sb[j] = false;
  }
  return { was: pieces(was, a, sa), is: pieces(is, b, sb) };
}
