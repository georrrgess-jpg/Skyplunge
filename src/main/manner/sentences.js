'use strict';
// What is wrong with how sentences are built: too long, chained on "and", two glued with a comma, all beginning alike, all
// of one length, or filled with phrases that say nothing. Only what can be told for certain from the words; whether a text
// is well put is not for a PC to say.
const { tongueOf } = require('../text/tongue');
const { running, counted } = require('./levels');

const LONG = 40, CHAIN = 22, NEAR = 2, LIKE = 3, SAME_LENGTH = 5;
const AND = { en: 'and|but|so|then', de: 'und|aber|also|dann', fr: 'et|mais|donc|puis|alors', es: 'y|pero|así que|entonces|luego', it: 'e|ma|quindi|poi|allora', pt: 'e|mas|então|depois', nl: 'en|maar|dus|toen|dan', sv: 'och|men|så|sedan', da: 'og|men|så' };
// What begins a clause of its own behind such a word.
const WHO = {
  en: "(?:i|we|he|she|it|they|you|there|this|that|nobody|everybody|somebody|everyone)(?:'\\w+)? |(?:the|my|our|your|his|her|their|a|an|\\p{Lu}\\p{Ll}+) (?:\\p{L}+ ){0,2}?(?:is|are|was|were|has|have|had|will|would|can|could|should|did|does|\\p{L}+ed|went|came|said|took|got|made|gave|left|saw) ",
  de: '(?:ich|wir|er|sie|es|ihr|du|man|das|dies|niemand|jeder) |(?:der|die|das|mein\\w*|unser\\w*|sein\\w*|ihr\\w*|ein\\w*) \\p{L}+ (?:ist|sind|war|waren|hat|haben|hatte|wird|wurde|kann|soll|muss|kam|ging) |(?:ist|sind|war|waren|hat|haben|hatte|wird|wurde|kann|kam|ging|sagte) (?:ich|wir|er|sie|es|man) ',
  fr: "(?:je|j'|nous|il|elle|ils|elles|on|tu|vous|ce|c'|cela|ça) ?", es: '(?:yo|nosotros|él|ella|ellos|ellas|usted|ustedes|esto|eso|me|se|no|es|fue|era|está|hay) ', it: '(?:io|noi|lui|lei|loro|questo|si|non|è|era|ha|ho) ', pt: '(?:eu|nós|ele|ela|eles|elas|você|vocês|isso|isto|não|é|foi|era|está) ',
  nl: '(?:ik|we|wij|hij|zij|ze|het|je|jij|dit|dat|er|niemand) ', sv: '(?:jag|vi|han|hon|de|det|den|du|ni|man) ', da: '(?:jeg|vi|han|hun|de|det|den|du|i|man) ',
};
const rules = new Map();
const chainRule = (t) => {
  if (!rules.has(t)) rules.set(t, new RegExp(`(?<![\\p{L}])(?:${AND[t]})(?: (?:${AND[t]}))? (?=${WHO[t]})`, 'giu'));
  return rules.get(t);
};
const VERB = "(?:'(?:s|m|re|ve|ll|d)|n't)|(?<![\\p{L}])(?:is|are|was|were|am|has|have|had|will|would|can|could|should|must|may|might|do|does|did|went|came|said|took|got|made|gave|left|saw|want|wants|need|needs|know|knows|think|like|likes|love|loves|hope|feel|felt|found|ran|sat|stood|began|knew|told|brought|bought|paid|sent|wrote|\\p{L}{2,}ed)(?![\\p{L}])";
const FULL = { en: new RegExp(VERB, 'iu'), de: /(?<![\p{L}])(?:ist|sind|war|waren|bin|hat|haben|habe|hatte|hatten|wird|werden|wurde|kann|können|soll|sollte|muss|müssen|will|wollen|mag|kam|ging|sagte|\p{L}{3,}(?:te|ten))(?![\p{L}])/iu };
const SPLICE = {
  en: /, (?=(?:(?:i|we|he|she|it|they|you|there|this|that|these|those)(?:'(?:s|m|re|ve|ll|d)|n't| (?:\p{L}+ly |also |just |still |never |always |really )?(?:is|are|was|were|am|has|have|had|will|would|can|could|should|must|may|might|do|does|did|don't|didn't|doesn't|can't|won't|isn't|went|came|took|got|made|gave|left|saw|want|wants|need|needs|know|knows|like|likes|love|hope|feel|felt|found|\p{L}{2,}ed|\p{L}{2,}s))(?![\p{L}])))/giu,
  de: /, (?=(?:ich|wir|er|es|man|das|dies) (?:ist|sind|war|waren|bin|hat|haben|habe|hatte|wird|werden|wurde|kann|können|soll|sollte|muss|müssen|will|wollen|mag|kam|ging|\p{L}{3,}(?:te|ten))(?![\p{L}]))/giu,
};
// Before these no comma is wrong: "When it rains, we stay", "He said, it is fine", "I know, it is late".
const UNDER = {
  en: /^(?:["'(]*)(?:if|when|whenever|while|as|since|because|although|though|even|after|before|once|unless|until|where|wherever|whether|given|now that|in case|the (?:more|less|sooner|longer|better)|in|on|at|for|from|with|without|during|despite|by|to|of course|however|therefore|moreover|furthermore|in fact|unfortunately|fortunately|yes|no|well|who|which|what|how|\p{L}+ing|that)(?![\p{L}])|(?:say|says|said|think|thinks|thought|know|believe|guess|hope|suppose|mean|ask|asked|told \p{L}+|wrote|see|look)$|(?<![\p{L}])(?:if|when|while|because|although|though|since|unless|until|where|who|which|whose|that|as|what)(?![\p{L}])[^,]*$/iu,
  de: /^(?:wenn|weil|da|als|ob|obwohl|nachdem|bevor|während|sobald|solange|dass|falls|je|wer|was|wo|wie|um|ja|nein)(?![\p{L}])|(?:sagt|sagte|denke|denkt|glaube|glaubt|hoffe|meine|meint|finde|findet|weiß|schreibt|schrieb|fragt)$|(?<![\p{L}])(?:wenn|weil|als|ob|obwohl|nachdem|bevor|während|sobald|dass|falls|was|wo|wie)(?![\p{L}])[^,]*$/iu,
};
const EMPTY = {
  en: /\b(?:it is (?:important|worth|essential|crucial|interesting) (?:to )?(?:note|noting|mention|mentioning|remember|point out|understand|emphasi[sz]e)(?:ing)?(?: here)? that|it should be (?:noted|mentioned|pointed out|emphasi[sz]ed) that|needless to say|it goes without saying(?: that)?|in today's (?:fast-paced |modern |digital |ever-changing )?(?:world|society|age|landscape)|at the end of the day|when it comes to|in order to|due to the fact that|in light of the fact that|despite the fact that|for all intents and purposes|as a matter of fact|last but not least|first and foremost|in the realm of|a testament to|plays? an? (?:crucial|vital|key|important|pivotal|significant) role in|in conclusion, it (?:is|can be)|delve into|navigat(?:e|ing) the complexities of|the fact of the matter is|at this point in time|in the event that|with regards? to the fact|i would like to take this opportunity to|please do not hesitate to|it can be said that|there is no doubt that|by means of|ever-evolving|in terms of)\b/gi,
  de: /(?<![\p{L}])(?:es ist (?:wichtig|erwähnenswert|anzumerken|zu beachten|festzuhalten)(?: zu (?:beachten|erwähnen|betonen|wissen))?,? ?(?:dass)?|an dieser stelle (?:sei|soll|möchte ich)|in der heutigen zeit|in der heutigen (?:schnelllebigen|modernen) welt|nicht zuletzt|im endeffekt|letzten endes|aufgrund der tatsache,? dass|unter berücksichtigung der tatsache|es sei (?:darauf hingewiesen|erwähnt|angemerkt)|im rahmen (?:von|der|des)|zum jetzigen zeitpunkt|in keinster weise|spielt eine (?:wichtige|entscheidende|zentrale|große) rolle|selbstverständlich ist es so)(?![\p{L}])/giu,
};

const first = (s) => (/[\p{L}\p{N}]+(?:['’]\p{L}+)?/u.exec(s)?.[0] || '').toLowerCase();

/**
 * @param o most: words in a sentence that the level allows; 40 without one
 * @returns [{ kind, from, to, words }]; kind: long chain splice alike even empty. An `alike` or `even` covers all the sentences that it is about
 */
function faults(text, { most = LONG, tongue = tongueOf(text) } = {}) {
  text = String(text || '');
  const t = tongue || 'en', known = Object.hasOwn(AND, t), out = [], all = counted(text, t, { lists: false });
  const add = (kind, from, to, words) => out.push({ kind, from, to, words });
  for (const s of all) {
    const raw = text.slice(s.from, s.to).replace(/’/g, "'").replace(/["“”„«»][^"“”„«»]*["“”«»]/g, (q) => 'x'.repeat(q.length)), n = s.words.length;
    if (n > most) add('long', s.from, s.to, n);
    if (!known) continue;
    const links = [...raw.matchAll(chainRule(t))].length; // three short ones are no chain yet
    if (links >= 3 || (links === 2 && n > CHAIN)) add('chain', s.from, s.to, n);
    if (SPLICE[t]) for (const m of raw.matchAll(SPLICE[t])) {
      const before = raw.slice(0, m.index).split(/[;:—–]|, /).at(-1).trim(), start = raw.slice(0, m.index).trim();
      if (before.split(' ').length < 2 || !FULL[t].test(before) || UNDER[t].test(before) || UNDER[t].test(start) || /(?:^|, )(?:and|or|nor|und|oder) [^,]*$/i.test(before)) continue;
      add('splice', s.from, s.to, n);
      break;
    }
    if (EMPTY[t]) for (const m of raw.matchAll(EMPTY[t])) add('empty', s.from + m.index, s.from + m.index + m[0].length, m[0].split(/\s+/).length);
  }
  // Runs are looked for within a paragraph's neighbours; a list or a heading between two sentences ends one.
  const begins = all.map((s) => first(text.slice(s.from, s.to)));
  let covered = -1;
  for (let i = 0; i < all.length; i++) {
    let j = i;
    while (j + 1 < all.length && begins[j + 1] && begins[j + 1] === begins[i] && near(text, all[j], all[j + 1])) j++;
    if (begins[i] && j - i + 1 >= LIKE) (add('alike', all[i].from, all[j].to, j - i + 1), (covered = j));
    i = j;
  }
  if (covered < 0 && all.length >= 5) {
    const count = new Map();
    for (const b of begins) if (b) count.set(b, (count.get(b) || 0) + 1);
    const top = [...count].sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] / all.length >= 0.6) add('alike', all[0].from, all.at(-1).to, top[1]);
  }
  for (let i = 0; i < all.length; i++) {
    let j = i, low = all[i].words.length, high = low;
    while (j + 1 < all.length) {
      const n = all[j + 1].words.length, lo = Math.min(low, n), hi = Math.max(high, n);
      if (hi - lo > NEAR || !near(text, all[j], all[j + 1])) break;
      (low = lo), (high = hi), j++;
    }
    if (j - i + 1 >= SAME_LENGTH) (add('even', all[i].from, all[j].to, Math.round((low + high) / 2)), (i = j));
  }
  return out.sort((a, b) => a.from - b.from);
}
const near = (text, a, b) => !/\S/.test(text.slice(a.to, b.from).replace(/[)"”’*_]/g, ''));

module.exports = { faults, running, LONG };
