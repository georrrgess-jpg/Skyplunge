'use strict';
// "Google cheap flights to Rome" and then "no, Milan": the one word that was wrong gives way, and the rest of the search stays.
// Like is put in the place of like: a place for a place, a year for a year, a name for a name, and what follows the same small
// word for what followed it. Searching for "Milan" alone would throw away what they had already said.
const { straight } = require('../language');

const SMALL = 'to|for|in|from|with|without|by|near|about|under|over|at|on|of|around|between|before|after';
const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december';
// Kinds of things that people name one of and then correct to another. Only what is in the same row can take the other's place.
const DAYS = '(?:mon|tues|wednes|thurs|fri|satur|sun)days?|today|tomorrow|tonight|(?:this|next) (?:week|weekend|month|year)|spring|summer|autumn|winter';
const ROWS = [
  '(?:19|20)\\d\\d(?:s|/\\d\\d)?', MONTHS, DAYS,
  'red|blue|green|yellow|orange|purple|pink|black|white|brown|gr[ea]y|beige|gold|silver|navy|turquoise', 'guitar|piano|violin|drums?|bass|ukulele|cello|flute|saxophone|trumpet|singing|keyboard|banjo|clarinet|harp',
  'beginners?|kids?|children|toddlers?|babies|adults?|teens?|teenagers?|seniors?|men|women|girls?|boys?|students?|experts?|advanced', 'english|spanish|french|german|italian|portuguese|dutch|japanese|chinese|mandarin|korean|arabic|russian|hindi|swedish|greek|turkish|polish',
  'cats?|dogs?|puppy|puppies|kittens?|horses?|birds?|fish|rabbits?|hamsters?|parrots?', 'laptops?|phones?|tablets?|headphones|earbuds|monitors?|keyboards?|mice|mouse|cameras?|printers?|speakers?|tvs?|watch(?:es)?|desktops?',
  'flights?|trains?|bus(?:es)?|hotels?|hostels?|ferries|ferry|cars?', 'shoes|boots|sandals|trainers|sneakers|slippers|socks|jackets?|coats?|shirts?|dress(?:es)?|trousers|jeans|hats?', 'breakfast|lunch|dinner|dessert|brunch|supper',
  'chicken|beef|pork|lamb|salmon|tofu|turkey|prawns?|shrimp|lentils?|chickpeas?', 'pancakes|waffles|muffins|cookies|brownies|crepes|scones|bread|cake|pie|pizza|pasta|soup|salad|curry|risotto|lasagn[ea]',
  '\\d+(?:[.,]\\d+)?',
].map((w) => ({ all: new RegExp(`^(?:${w})$`, 'i'), any: new RegExp(`(?<![\\w'.,-])(?:${w})(?![\\w'-])`, 'gi') }));
const DATED = new RegExp(`^(?:${[MONTHS, DAYS].join('|')}|\\d+)\\b`, 'i');
/** Words that say what kind of thing is looked for, so that the word before them is the one that was meant otherwise: "piano lessons". */
const HEADS = /^(?:lessons?|class(?:es)?|courses?|tutorials?|recipes?|tickets?|videos?|songs?|music|chords|lyrics|prices?|reviews?|news|weather|forecast|exercises?|workouts?|shops?|stores?|restaurants?|jobs?|games?|books?|films?|movies?|tips|ideas|times?|results?|scores?|map|photos?|pictures?|images?)$/i;
const NAME = /^(?:(?:the|new|san|los|las|el|la|le|st\.?) )?\p{Lu}[\p{L}'’.-]*(?: (?:(?:of|de|van|the|and) )?\p{Lu}[\p{L}'’.-]*){0,3}$/iu;
const isName = (s) => NAME.test(s) && /\p{Lu}/u.test(s);

/**
 * @param query what was looked for  @param to what they now say it should have been
 * @returns the query as they want it; '' when it is plain that all of it gives way; null when it is not plain which word does
 */
function swap(query, to) {
  const q = straight(query).trim(), t = straight(to).replace(/[.!?…\s]+$/, '').trim(), words = q.split(/\s+/), said = t.split(/\s+/);
  if (!q || !t) return '';
  const first = new RegExp(`^(${SMALL}) (.+)$`, 'i').exec(t);
  if (first) {
    // "No, to Milan": what stood behind that word, as far as the next one.
    const all = [...q.matchAll(new RegExp(`(?<![\\w'])${first[1]} (.+?)(?= (?:${SMALL}) |$)`, 'gi'))], when = DATED.test(first[2]);
    const same = all.filter((m) => DATED.test(m[1]) === when).at(-1) || (all.length === 1 && !when && !DATED.test(all[0][1]) && all[0]); // "in Paris in May", "no, in Lyon"
    return same ? `${q.slice(0, same.index)}${t}${q.slice(same.index + same[0].length)}` : `${q} ${t}`;
  }
  const bare = t.replace(/^(?:the|a|an) /i, ''), ones = / ones?$/i.test(bare), core = bare.replace(/ ones?$/i, '');
  for (const { all, any } of ROWS) {
    if (!all.test(core)) continue;
    const at = [...q.matchAll(any)].at(-1);
    if (at) return `${q.slice(0, at.index)}${core}${q.slice(at.index + at[0].length)}`;
  }
  // "How to clean white trainers", "suede boots": the kind of thing they name last, with the one word that says which.
  const [which, noun] = core.split(' ');
  for (const { all, any } of core.split(' ').length === 2 ? ROWS : []) {
    const at = all.test(noun) && [...q.matchAll(any)].at(-1), before = at && q.slice(0, at.index), say = /^(.*?)([\p{L}-]+) $/u.exec(before || '');
    if (!at || all.test(which)) continue;
    const theirs = say && !new RegExp(`^(?:${SMALL}|the|a|an|my|best|new|cheap|some)$`, 'i').test(say[2]) && !/\bto $/i.test(say[1]);
    return `${theirs ? say[1] : before}${core}${q.slice(at.index + at[0].length)}`;
  }
  if (ones) return words.length > 1 ? `${core} ${words.slice(1).join(' ')}` : `${core} ${q}`;
  // A name for a name. The first word of a sentence has a capital anyway, so one that stands behind another counts more.
  if (isName(t)) {
    const names = [...q.matchAll(/(?<![\p{L}'])\p{Lu}[\p{L}'’.-]*(?: (?:(?:of|de|van) )?\p{Lu}[\p{L}'’.-]*)*/gu)].filter((m) => !DATED.test(m[0])), last = names.filter((m) => m.index).at(-1) || (words.length < 4 && names.length === 1 && names[0]);
    if (last && / by $/i.test(q.slice(0, last.index))) return ''; // "Yellow by Coldplay", "no, Clocks": the song or the band, and nobody knows which
    if (last && last[0] !== q) return `${q.slice(0, last.index)}${t}${q.slice(last.index + last[0].length)}`;
  }
  if (said.length >= words.length || words.length < 2) return '';
  // Without a capital: "flights to rome", "milan".
  const place = said.length < 3 && new RegExp(`^(.+ (?:to|in|from|near)) (\\S+)$`, 'i').exec(q);
  if (place && !ROWS.some((r) => r.all.test(core))) return `${place[1]} ${t}`;
  if (said.length === 1 && HEADS.test(words[1])) return [t, ...words.slice(1)].join(' ');
  return words.length < 4 ? '' : null;
}

const PIECE = "(?:the |my )?([\\p{L}\\d][\\p{L}\\d'’-]*(?: [\\p{L}\\d'’-]+){0,3})";
const NOT_BUT = new RegExp(`^(?:no+[\\s,.]+)?(?:i (?:said|meant)[\\s,]+)?not ${PIECE}[\\s,.]*[,.](?: but| i (?:said|meant)| it'?s)* ${PIECE}$`, 'iu');
const BUT_NOT = new RegExp(`^(?:no+[\\s,.]+)?(?:i (?:said|meant)[\\s,]+)?${PIECE}[\\s,]*,? (?:and )?not ${PIECE}$`, 'iu');

/** "Not Lisa, Laura", "I meant minutes, not hours": what they had said, with the one in the place of the other. '' when it isn't in there. */
function instead(before, text) {
  const t = straight(text).replace(/[.!?…\s]+$/, ''), heard = straight(before).replace(/[.!?…\s]+$/, ''), a = NOT_BUT.exec(t), b = !a && BUT_NOT.exec(t);
  const [not, but] = a ? [a[1], a[2]] : b ? [b[2], b[1]] : [];
  if (!not) return '';
  // Only as a word of its own; "hours" also stands for the "hour" they had said.
  const one = new RegExp(`(?<![\\p{L}\\d])${not.replace(/s$/i, '')}(?:s|(?<=s))?(?![\\p{L}\\d])`, 'giu'), at = [...heard.matchAll(one)];
  return at.length === 1 ? `${heard.slice(0, at[0].index)}${but}${heard.slice(at[0].index + at[0][0].length)}` : '';
}

module.exports = { swap, instead };
