'use strict';
// Names of programs, windows, tabs and sites as they are said, heard and
// misheard: "crow m" is Chrome and "calculate her" the calculator, while "the
// times" is not Teams. Compared by spelling and by sound.

const norm = (s) => s.toLowerCase().replace(/\.(exe|lnk)$/, '').replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim();
const squash = (s) => norm(s).replace(/ /g, '');

// Letters as they are written down when somebody spells: "vee ess code".
const LETTERS = { ay: 'a', bee: 'b', cee: 'c', see: 'c', dee: 'd', ef: 'f', eff: 'f', gee: 'g', aitch: 'h', jay: 'j', kay: 'k', el: 'l', em: 'm', en: 'n', oh: 'o', pee: 'p', pea: 'p', cue: 'q', queue: 'q', ess: 's', tee: 't', tea: 't', vee: 'v', ex: 'x', why: 'y', zed: 'z', zee: 'z' };
const spelled = (s) => s.replace(/\S+/g, (w) => (Object.hasOwn(LETTERS, w) ? LETTERS[w] : w));

const VOWELS = { a: 'A', e: 'E', i: 'E', o: 'O', u: 'U', y: 'E' };

/** A rough idea of how something sounds: consonants that are heard alike, and the colour of each vowel. */
function sound(text) {
  let s = norm(text).replace(/(^| )x(?= )/g, '$1ex').replace(/[^a-z0-9+#]/g, '');
  s = s.replace(/tch/g, 'C').replace(/sch|chr/g, (m) => (m === 'chr' ? 'kr' : 'sk')).replace(/ch/g, 'C').replace(/sh|tion/g, (m) => (m === 'sh' ? 'S' : 'Sn')).replace(/ph/g, 'f').replace(/th/g, 'T').replace(/([aeiou])gh/g, '$1').replace(/^wr/, 'r').replace(/^kn/, 'n').replace(/dg/g, 'j');
  s = s.replace(/x/g, 'ks').replace(/c(?=[eiy])/g, 's').replace(/ck|c|q/g, 'k').replace(/z/g, 's');
  s = s.replace(/i([a-z])e(?=s?$)/, 'Y$1').replace(/([^aeiou])e$/, '$1'); // the silent e of "time"
  s = s.replace(/^y/, 'J').replace(/([a-zA-Z])h/g, '$1');
  s = s.replace(/([aeiouy])(?:[aeiouy]|w(?![aeiouy]))*/g, (_, v) => VOWELS[v]);
  s = s.replace(/d$/, 't');
  return s.replace(/(.)\1+/g, '$1');
}

/** How many letters to change, add, drop or swap to get from one word to the other. Gives up past `most`. */
function edits(a, b, most = Infinity) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      let n = Math.min(last[j] + 1, now[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n = Math.min(n, before[j - 2] + 1);
      now[j] = n;
      if (n < least) least = n;
    }
    if (least > most) return most + 1;
    [before, last] = [last, now];
  }
  return last[b.length];
}

const share = (a, b) => {
  const longest = Math.max(a.length, b.length);
  return longest ? 1 - edits(a, b, Math.ceil(longest * 0.5)) / longest : 0;
};

const known = new Map();
/** The forms in which a word is compared, kept for next time. */
function heard(text) {
  let h = known.get(text);
  if (!h) {
    if (known.size > 4000) known.clear();
    known.set(text, (h = { plain: squash(text), sound: sound(text) }));
  }
  return h;
}

/**
 * How alike two names are, 0 to 1, or 0 when it takes imagination.
 * Short names have to sound exactly alike, as there are too many words like them.
 */
function alike(said, name, { strict = false } = {}) {
  const a = heard(said), b = heard(name);
  if (!a.plain || !b.plain) return 0;
  if (a.plain === b.plain) return 1;
  const longest = Math.max(a.plain.length, b.plain.length), shortest = Math.min(a.plain.length, b.plain.length);
  if (shortest < 4 || shortest / longest < 0.6) return 0;
  const bySound = share(a.sound, b.sound);
  if (bySound < 0.7) return 0;
  const bySpelling = share(a.plain, b.plain);
  if (bySpelling < 0.5) return 0;
  if (strict || shortest < 6) return bySound === 1 ? Math.max(0.9, bySpelling) : 0;
  const s = Math.max(bySpelling, bySound * 0.97);
  return s >= (longest < 8 ? 0.83 : 0.8) ? s : 0;
}

/**
 * The one name that was meant, among { name, ... } things, or null when two are about as likely.
 * @returns { item, score, rival }
 */
function closest(said, items, { strict = false, nameOf = (x) => x.name } = {}) {
  let best = null, score = 0, rival = null, second = 0;
  for (const item of items) {
    const names = [].concat(nameOf(item));
    let s = 0;
    for (const n of names) s = Math.max(s, alike(said, n, { strict }));
    if (s > score) [rival, second, best, score] = [best, score, item, s];
    else if (s > second) [rival, second] = [item, s];
  }
  if (!best) return null;
  return { item: best, score, rival: second > score - 0.07 ? rival : null };
}

module.exports = { norm, squash, spelled, sound, edits, alike, closest };
