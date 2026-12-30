'use strict';
// How much what was read looks like something that somebody wrote: a word is a word, a number a number. The reader of
// Windows never says how sure it is, so this and a second reading are what Bob knows about it.

// The words that every page of a language has. They say that it is a language, and which one.
const SMALL = {
  en: 'the of and to in is for on with that are this you be or not it at an by from as was have has will can we my your our which their there been were they but all if his her would when',
  de: 'der die das und ist mit von den zu nicht ein eine einen dem im am sie wir für auf auch als bei oder sich nach werden wird sind aus zum zur ihre ihren bitte über',
  fr: 'le les et est des une pour dans que qui du au aux sur avec par vous nous votre sont pas cette ses ce être plus',
  es: 'el los las y por con para una del que en su sus es se como más pero este esta son usted muy',
  it: 'il di che per non gli della nel sono una con alla anche più del dei le questo questa si è',
  pt: 'os as um uma para com não que do da dos das em no na por mais seu sua ao você são',
  nl: 'het een van op te en niet zijn voor met aan dat deze ook wordt naar bij uw onze worden of',
  sv: 'och att det som en är på för med av den till inte har om ett vi du kan från',
  da: 'og at det er en på for med af den til ikke har om et vi du kan fra som jeg',
  pl: 'i w na z do się nie jest to że od dla przez oraz po jak ich są przy',
};
const bald = (t) => t.normalize('NFD').replace(/\p{M}/gu, ''); // as eyes for another language read it: für is fur
const BY = Object.entries(SMALL).map(([k, v]) => [k, new Set(v.split(' ').flatMap((w) => (w.length > 2 ? [w, bald(w)] : [w])))]);
const LITTLE = new Set(Object.values(SMALL).flatMap((v) => v.split(' ')));
// The usual words of letters and papers. Of two readings of one word it tells which is likelier; nothing is ever changed for it.
const USUAL = new Set(`about above account address after again against also always amount another any apartment around available back bank because before below between blood book both bottle bottles bring building business call card care case center change charge check children city clean close closed code cold company contact copy cost could cover customer daily date day days dear delivery different does done door down due during each early email end error even evening every everything file fill find first five floor flat following food form four free friday full garden get give given going good group half hand help here high home hour hours house however information inside into invoice item items january february march april june july august september october november december just keep key kitchen know large last late later leave left less letter light line list little local long look made mail main make many meeting message minutes monday money month months more morning most much must name near need never new next night nine noon north note nothing number office often old once one only open order other out outside over own page paid paper part parts pay payment people per phone place please post price print private problem product public put question questions quickly read ready reason receipt receive red reference replaced report request room same saturday save second see send sent service set seven several shop should show side sign since six size small some something soon south start state station still stop street sunday switch switched system table take tax tell ten than thank them then these thing things three through thursday ticket time today together tomorrow total town tuesday turn two under until up use used very visit wait warm was water way wednesday week weeks well west what where while white who whole why wide window wish within without word words work working world would write year years yes yesterday`.split(/\s+/));
/** How likely a word is, for two readings of it: 2 for one that every text has, 1 for a good one. */
const likely = (t) => {
  const w = t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase();
  return USUAL.has(w) || (w.length > 1 && LITTLE.has(w)) ? 2 : good(t) >= 0.8 ? 1 : 0;
};
/** The language that the little words are of, when that is clear. @returns 'de' and the like, or '' */
function tongueOf(lines) {
  const words = lines.flat().slice(0, 600).map((b) => b.text.toLowerCase().replace(/[^\p{L}]/gu, '')).filter(Boolean);
  const sums = BY.map(([k, set]) => [k, words.filter((w) => set.has(w)).length]).sort((a, b) => b[1] - a[1]);
  return sums[0][1] >= 3 && sums[0][1] >= 1.5 * sums[1][1] ? sums[0][0] : '';
}
const WORD = /^[^\p{L}\p{N}\s]{0,2}(?:\p{L}\p{Ll}*(?:['’.-](?:\p{L}\p{Ll}*)?)*|\p{Lu}+(?:[-'’]\p{Lu}+)*(?:['’]?s)?|\p{Lu}\p{Ll}+\p{Lu}\p{Ll}+|[\p{Lo}\p{M}]+)[^\p{L}\p{N}\s]{0,3}$/u;
const NUMBER = /^[^\p{L}\p{N}\s]{0,2}[+-]?[$€£¥]?\p{N}[\p{N}.,:/ -]*(?:%|°|[$€£¥]|st|nd|rd|th|am|pm|[a-z]{1,2})?[^\p{L}\p{N}\s]{0,2}$/iu;
const CODE = /^[^\p{L}\p{N}\s]{0,2}\p{Lu}{1,4}[-/]?\p{N}[\p{N}\p{Lu}/-]*[^\p{L}\p{N}\s]{0,2}$/u;
const PLACE = /^[(<]?(?:https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|de|uk|eu|io|exe|pdf|docx?|xlsx?|png|jpe?g|txt|js|py))[)>.,;]?$/i;
const SIGN = /^(?:[&+=–—•*%$€£|/@#©®✓☐☑☒·-]|[.,:;!?])$/u;

const LONE = /^[^\p{L}\p{N}]*[b-hj-npqr-xz](?![.)])[^\p{L}\p{N}]*$|^i$/u;

/** @returns 1 for what is surely a word, a number or an address, 0 for what is not */
function good(word) {
  if (WORD.test(word)) return word.replace(/[^\p{L}]/gu, '').length > 1 || /^[^\p{L}]*[aiou][^\p{L}]*$/iu.test(word) ? 1 : 0.4;
  return NUMBER.test(word) || PLACE.test(word) ? 1 : CODE.test(word) ? 0.8 : SIGN.test(word) ? 0.5 : 0;
}

/** @returns { score, doubt, letters }: larger is better, for readings of the same picture */
function sense(lines) {
  let score = 0, letters = 0, fine = 0, known = 0, words = 0;
  for (const b of lines.flat()) {
    const n = b.text.replace(/[^\p{L}\p{N}]/gu, '').length, g = good(b.text);
    (words += 1), (letters += n), (fine += g * n);
    // Grain between the lines is read as single letters, and there are few of those that mean something.
    score += LONE.test(b.text) ? -2 : g >= 0.8 ? n : g * n - 0.6 * Math.max(1, n);
    if (LITTLE.has(b.text.replace(/[^\p{L}]/gu, '').toLowerCase())) known++;
  }
  return { score: score + 3 * known, letters, words, doubt: letters < 12 || fine < 0.85 * letters };
}

module.exports = { sense, good, likely, tongueOf };
