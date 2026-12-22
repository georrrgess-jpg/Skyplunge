'use strict';
// Words as they are compared, for what Bob remembers and for searching documents:
// "The Deposits were returned" and "return my deposit" have two words in common.

const VOWELS = '[aeiouy]';
const measure = (w) => (w.replace(/^[^aeiouy]+/, '').match(/[aeiouy]+[^aeiouy]+/g) || []).length;
const hasVowel = (w) => new RegExp(VOWELS).test(w);
const short = (w) => /[^aeiouy][aeiouy][^aeiouwxy]$/.test(w);
const STEP2 = [['ational', 'ate'], ['tional', 'tion'], ['enci', 'ence'], ['anci', 'ance'], ['izer', 'ize'], ['isation', 'ize'], ['ization', 'ize'], ['ation', 'ate'], ['ator', 'ate'], ['alism', 'al'], ['iveness', 'ive'], ['fulness', 'ful'], ['ousness', 'ous'], ['aliti', 'al'], ['iviti', 'ive'], ['biliti', 'ble'], ['entli', 'ent'], ['ousli', 'ous'], ['abli', 'able'], ['alli', 'al'], ['eli', 'e']];
const STEP3 = [['icate', 'ic'], ['ative', ''], ['alize', 'al'], ['iciti', 'ic'], ['ical', 'ic'], ['ful', ''], ['ness', '']];
const STEP4 = /(?:ement|ance|ence|able|ible|ment|ant|ent|ism|ate|iti|ous|ive|ize|al|er|ic|ou)$/;

// "Paid" is a form of "pay" that no rule leads to.
const FORMS = 'pay paid,send sent,buy bought,sell sold,write wrote written,spend spent,lend lent,build built,hold held,teach taught,bring brought,catch caught,choose chose chosen,drive drove driven,break broke broken,begin began begun,lose lost,meet met,win won,fly flew flown,eat ate eaten,drink drank drunk,speak spoke spoken,sleep slept,child children,person people,wife wives,life lives,leave left,grow grew grown,rise rose risen,steal stole stolen,bear born,sign signed'.split(',').map((l) => l.split(' '));
const known = new Map();
/** The part that a word keeps in all its forms, after Porter. */
function stem(word) {
  if (known.size === 0) for (const [first, ...others] of FORMS) others.forEach((o) => known.set(o, '').set(o, stem(first)));
  if (word.length < 3 || /[^a-z]/.test(word)) return word;
  const had = known.get(word);
  if (had !== undefined) return had;
  let w = word;
  w = w.replace(/sses$/, 'ss').replace(/ies$/, word.length <= 5 ? 'y' : 'i').replace(/([^s])s$/, '$1');
  if (/eed$/.test(w)) w = measure(w.slice(0, -3)) > 0 ? w.slice(0, -1) : w;
  else {
    const m = /^(.+)(?:ed|ing)$/.exec(w);
    if (m && hasVowel(m[1])) {
      w = m[1];
      if (/(?:at|bl|iz)$/.test(w)) w += 'e';
      else if (/([^aeiouylsz])\1$/.test(w)) w = w.slice(0, -1);
      else if (measure(w) === 1 && short(w)) w += 'e';
    }
  }
  if (/y$/.test(w) && hasVowel(w.slice(0, -1))) w = `${w.slice(0, -1)}i`;
  for (const [end, to] of STEP2) if (w.endsWith(end)) { if (measure(w.slice(0, -end.length)) > 0) w = w.slice(0, -end.length) + to; break; }
  for (const [end, to] of STEP3) if (w.endsWith(end)) { if (measure(w.slice(0, -end.length)) > 0) w = w.slice(0, -end.length) + to; break; }
  const end = STEP4.exec(w)?.[0] || (/[st]ion$/.test(w) ? 'ion' : '');
  if (end && measure(w.slice(0, -end.length)) > 1) w = w.slice(0, -end.length);
  if (/e$/.test(w) && (measure(w.slice(0, -1)) > 1 || (measure(w.slice(0, -1)) === 1 && !short(w.slice(0, -1))))) w = w.slice(0, -1);
  if (/ll$/.test(w) && measure(w) > 1) w = w.slice(0, -1);
  if (known.size > 50000) {
    known.clear();
    stem('paid');
  }
  known.set(word, w);
  return w;
}

// Words that say nothing about what a sentence is about.
const EMPTY = new Set(`a an the this that these those there here it its he she him her his hers they them their theirs i me my mine myself we us our ours you your yours
is are was were be been being am do does did doing done has have had having will would shall should can could may might must
and or but if then than so as at by for from in into of off on onto out over to up with without about after before again against between during through until while under above below
not no nor yes ok okay please just only also very too much many more most some any all each every both few other another such own same
who whom whose which what when where why how say said says tell told ask asked know get got give gave let make made want need like
getting going gonna go goes went come comes came using use used take takes took taking put puts really quite around since per via also there's lot lots thing things way
bob hey hi um uh s t re ve ll d m don doesn didn isn aren wasn weren won wouldn couldn shouldn hasn haven ain`.split(/\s+/));

const plain = (s) => s.normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[‘’]/g, "'").toLowerCase();
/** The words of a text, in small letters and without accents. "1,200.50" and "14" stay as they are. */
const split = (s) => plain(s).replace(/'s\b/g, '').replace(/(\d)[,'](?=\d{3}\b)/g, '$1').match(/\p{N}+(?:\.\p{N}+)?|\p{L}+/gu) || [];
/** The stems of the words that matter. */
const terms = (s) => split(s).filter((w) => !EMPTY.has(w)).map(stem);

/** The forms of a word that share its stem but not their letters: for "pay" also "paid". */
const formsOf = (s) => FORMS.find(([first]) => stem(first) === s) || [];

module.exports = { stem, formsOf, split, terms, plain, EMPTY };
