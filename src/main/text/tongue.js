'use strict';
// Which language a text is in, as far as its letters and its smallest words tell. It is only used to
// notice that a new version came in the wrong one, so it says nothing when it is not sure.

const SCRIPTS = [
  ['ja', /[\u3040-\u30ff]/g], ['ko', /[\uac00-\ud7af]/g], ['zh', /[\u4e00-\u9fff]/g], ['ar', /[\u0600-\u06ff]/g], ['he', /[\u0590-\u05ff]/g], ['el', /[\u0370-\u03ff]/g], ['cyr', /[\u0400-\u04ff]/g],
  ['hi', /[\u0900-\u097f]/g], ['bn', /[\u0980-\u09ff]/g], ['pa', /[\u0a00-\u0a7f]/g], ['gu', /[\u0a80-\u0aff]/g], ['ta', /[\u0b80-\u0bff]/g], ['te', /[\u0c00-\u0c7f]/g], ['kn', /[\u0c80-\u0cff]/g], ['ml', /[\u0d00-\u0d7f]/g], ['th', /[\u0e00-\u0e7f]/g], ['ka', /[\u10a0-\u10ff]/g], ['hy', /[\u0530-\u058f]/g],
];
const SMALL = Object.fromEntries(Object.entries({
  en: 'the and of to is are was were you your for with this that have has will would not we our they it be from at please can could should which there their what when my he she his her but as by an on if so do does me i us them been i\'m it\'s don\'t we\'re',
  de: 'der die das und ist sind war nicht ich sie wir ihr ihnen ihre mit für auf ein eine einen einem einer dem den des zu im am von bitte können wird werden auch wie noch uns mir mich haben hat wenn oder aber dass bei nach ob sehr',
  fr: 'le la les des et est sont pas je vous nous votre vos notre avec pour sur un une du au aux que qui dans ce cette ces il elle être avoir plus mais si merci se ne par bien très de en à',
  es: 'el la los las y es son no usted ustedes nosotros su sus con para por un una del al que en este esta estos se me te lo como más pero si gracias muy ha han está están de mi tu nos favor',
  it: 'il lo la gli le e è sono non io voi noi vostro con per su un una del della dei delle che in questo questa si mi ti ci come più ma se grazie molto ha di da al alla nel sia',
  pt: 'o a os as e é são não você vocês nós seu sua com para por um uma do da dos das que em este esta isso se me como mais mas obrigado obrigada muito tem foi ao no na nos de está pelo',
  nl: 'de het een en is zijn niet ik u wij we jullie jij je met voor op van te dat die dit in aan om ook als maar bij naar kunt kunnen graag heb heeft hebben wordt uw ons er nog wel',
  sv: 'och är inte jag du vi ni det den en ett som på för med av till att har kan om men eller så också från din ditt mig oss vara skulle dig när detta',
  da: 'og er ikke jeg du vi de det den en et som på for med af til at har kan om men eller så også fra din dit mig os være skulle dig når dette i',
  pl: 'i jest nie się na w z do to że jak ale czy są o po za od dla przez proszę oraz tym tego ma mi mnie nam was już być jego tylko',
  cs: 'a je není se na v z do to že jak ale jsou o po za od pro prosím také tím toho má mi mě nám vás už být jeho jen jsem by',
  ro: 'și este nu în la cu pentru de pe un o că care sunt mai dar vă ne din să am ai are fi mulțumesc acest această',
  hu: 'a az és nem hogy van egy is ez azt meg de csak már kérem vagy mert kell ha lesz el volt nekem önnek köszönöm',
  fi: 'ja on ei että se en hän me te olen ovat oli mutta kun niin myös tai jos voi kiitos minä sinä tämä ole',
  tr: 've bir bu için ile da de değil çok ne var ama gibi daha lütfen olarak ben siz biz teşekkür mi mı olan kadar',
  id: 'dan yang di ke dari untuk dengan tidak ini itu saya anda kami kita akan ada pada adalah bisa atau juga sudah terima kasih',
  vi: 'và là không của có cho với các một người tôi bạn chúng này đó được trong đã sẽ những xin cảm ơn',
}).map(([code, words]) => [code, new Set(words.split(' '))]));

const CODES = {
  english: 'en', german: 'de', french: 'fr', spanish: 'es', italian: 'it', portuguese: 'pt', dutch: 'nl', flemish: 'nl', swedish: 'sv', danish: 'da', norwegian: 'da', polish: 'pl', czech: 'cs', slovak: 'cs', romanian: 'ro', hungarian: 'hu', finnish: 'fi', turkish: 'tr', indonesian: 'id', malay: 'id', vietnamese: 'vi',
  japanese: 'ja', korean: 'ko', chinese: 'zh', mandarin: 'zh', cantonese: 'zh', arabic: 'ar', persian: 'ar', farsi: 'ar', urdu: 'ar', pashto: 'ar', hebrew: 'he', yiddish: 'he', greek: 'el', russian: 'cyr', ukrainian: 'cyr', bulgarian: 'cyr', belarusian: 'cyr', macedonian: 'cyr', mongolian: 'cyr', kazakh: 'cyr',
  hindi: 'hi', marathi: 'hi', nepali: 'hi', bengali: 'bn', punjabi: 'pa', gujarati: 'gu', tamil: 'ta', telugu: 'te', kannada: 'kn', malayalam: 'ml', thai: 'th', georgian: 'ka', armenian: 'hy',
};
const NAMES = { cyr: 'the same language', ar: 'the same language', ...Object.fromEntries(Object.entries(CODES).reverse().filter(([, c]) => !['cyr', 'ar'].includes(c)).map(([n, c]) => [c, n.charAt(0).toUpperCase() + n.slice(1)])), da: 'the same language', cs: 'the same language', en: 'English', de: 'German', nl: 'Dutch', zh: 'Chinese', hi: 'the same language', he: 'Hebrew', id: 'the same language' };

/** The code of a language by its name, such as "Brazilian Portuguese", or ''. */
const codeOf = (name) => CODES[String(name || '').toLowerCase().split(' ').pop()] || '';

/** @returns the code of the language, or '' when it is too short or too mixed to tell */
function tongueOf(text) {
  const t = String(text || '').replace(/https?:\S+|(?<!\S)\S+@\S+/g, ' ').toLowerCase().replace(/’/g, "'");
  const letters = (t.match(/\p{L}/gu) || []).length;
  if (letters < 8) return '';
  for (const [code, rule] of SCRIPTS) if ((t.match(rule) || []).length > letters * (code === 'ja' ? 0.12 : 0.4)) return code;
  const words = t.match(/[\p{L}']+/gu) || [];
  if (words.length < 5) return '';
  const all = Object.entries(SMALL).map(([code, set]) => [code, words.filter((w) => set.has(w)).length]).sort((a, b) => b[1] - a[1]);
  const [[code, most], [, second]] = all;
  return most >= 2 && most / words.length >= 0.16 && most >= second * 1.35 + 0.5 ? code : '';
}

module.exports = { CODES, tongueOf, codeOf, nameOf: (code) => NAMES[code] || 'the same language' };
