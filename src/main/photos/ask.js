'use strict';
// Takes apart what somebody says about their photos: what is to be seen, what is not, when, where, and who. All of it on
// the PC. What is left over in words goes to the network that compares sentences with pictures (clip.js).
const { when, unread } = require('./when');
const { plain } = require('./places');
const { tidy } = require('../language');

const PICS = "(?:photos?|pictures?|pics?|pix|images?|snap ?shots?|snaps|shots?|photographs?|screen ?shots?|selfies)";
const LEAD = new RegExp(`^(?:(?:show|find|get|give|bring(?: up)?|pull up|display|open|see|search(?: for)?|look(?: for| up| through)?|where(?: is|'s| are)|i(?:'m| am) looking for|do i have|have i got|are there|is there|what)(?: me| us)?\\s+)?(?:(?:all|any|some|a few|every one|every)(?: of)?\\s+)?(?:(?:my|our|the|those|that|these|this|a|an|only|just)\\s+)*(?:(?:own|old|best|nicest|favou?rite|other)\\s+)*${PICS}\\b\\s*`, 'i');
const ASKING = /^(?:show|find|get|give|bring(?: up)?|pull up|display|see|search(?: for)?|look for|where (?:is|are))(?: me| us)?\s+(?=\S)/i;
const LINK = /^(?:of|with|showing|that (?:show|have|has|shows)|which (?:show|have)|where (?:there (?:is|are|was|were)|you (?:can )?see|i can see|we see)|where|in which|containing|about|from when|when)\s+/i;
const PEOPLE = '(?:people|persons?|anyone|anybody|any one|humans?|faces?|someone|somebody|crowds?|men|women|tourists)';
const NOT = /\b(?:without|with no|with ?out any|but (?:not|no|without)|(?:and |but )?not? showing|(?:that |which )?(?:do not|don't|does not|doesn't) (?:have|show)|no|minus|except(?: for)?|excluding|leave out|leaving out)\s+(?:any |the |a |an )?(.+?)(?=\s*(?:,|;|\b(?:and |but )?(?:from|taken|shot|in|at|near|with|without|only|please)\b|$))/gi;
/** Words that are also towns. They count as one only when they are written with a capital. */
const COMMON = new Set('nice bath reading cork orange mobile split man of bar bergen hell bari victoria sandwich gold best born bend buffalo phoenix cologne florence sofia charlotte jackson lincoln madison aurora eden sale deal rugby ware wells rye battle march male lens tours angers van batman boxing windsor bingo surprise normal enterprise independence paradise love green lake park beach garden snow wood hill home sky sea river summer winter spring sun moon rain night day morning evening white black red blue brown gray dog cat water field forest island mountain city town village church castle bridge harbor market street house wedding party birthday holiday vacation christmas concert zoo museum kitchen car train boat plane sunset sunrise'.split(' '));
const PLACE = /(?<![\p{L}\p{N}])((?:taken |shot |made )?(?:only |just )?(?:taken |shot |made )?(?:from|in|at|near|around|close to|of|outside|by)) (the )?([\p{L}][\p{L}.'’-]*(?: [\p{L}][\p{L}.'’-]*){0,3})/giu;

/** The place that is named, the longest name that fits first. @returns { where, rest, soft } */
function place(text, places, mine) {
  PLACE.lastIndex = 0;
  for (let m; (m = PLACE.exec(text)); PLACE.lastIndex = m.index + m[1].length) { // on from the next word: "in the waves from Spain"
    const words = m[3].split(' '), how = m[1].toLowerCase();
    for (let n = words.length; n > 0; n--) {
      const said = words.slice(0, n).join(' '), low = plain(said);
      if (!low || (n === 1 && low.length < 3 && !/^(?:uk|us|la)$/i.test(low))) continue;
      if (/^us$/.test(said)) continue; // "a photo of us"
      const got = places.find(said, mine);
      if (!got) continue;
      const capital = /^\p{Lu}/u.test(said), been = !!mine && got.kind === 'town' && mine.spots.some(([a, b]) => Math.hypot(a - got.lat, b - got.lon) < 0.3);
      if (got.kind !== 'country' && COMMON.has(low) && !capital) continue;
      if (got.kind === 'region' && m[2] && !capital && !got.ids.some((i) => mine?.region.has(i))) continue; // "at the pool" is not in the Congo
      if (got.kind === 'town' && ((m[2] && !got.spot) || !(capital || been || got.many >= 1 << 18))) continue;
      const from = m.index, to = m.index + m[1].length + 1 + (m[2]?.length || 0) + said.length;
      return { where: { ...got, said, ...(how === 'of' && { soft: true }) }, rest: `${text.slice(0, from)} ${text.slice(to)}`.replace(/\s+/g, ' ').trim() };
    }
  }
  return null;
}

/** The people that are named: those that they have given a name to. @param names [{ id, name }] */
function who(text, names) {
  const out = [];
  let rest = text;
  for (const g of [...names].sort((a, b) => b.name.length - a.name.length)) {
    const re = new RegExp(`(?:\\b(?:of|with|showing|and|&|plus)\\s+)?(?<![\\p{L}\\p{N}])${g.name.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&')}(?:'s)?(?![\\p{L}\\p{N}])(?:\\s+together\\b)?`, 'iu');
    // A name that is a word as well, such as Rose, counts with its capital.
    const m = re.exec(rest);
    if (!m || (/^(?:rose|lily|daisy|ivy|may|april|june|summer|will|mark|grace|hope|joy|art|bill|faith|jade|ruby|olive|sunny|amber|dawn|robin|jack|bob)$/i.test(g.name) && !/\p{Lu}/u.test(m[0]))) continue;
    out.push(g);
    rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
  }
  return { who: out, rest: rest.replace(/\s+/g, ' ').trim() };
}

const EMPTY = /^(?:(?:the|a|an|and|or|of|with|from|in|at|on|to|by|that|there|is|are|it|them|ones?|those|these|some|any|all|only|just|me|my|our|i|we|where|which|when|taken|shot|made|took|show|pictures?|photos?|once|please|again|having|have|had|been|was|were|together|you|best|good|nice|beautiful)\b\s*)*$/i;
const clean = (s) => s.replace(/\s+([,.;])/g, '$1').replace(/^[\s,.;:-]+|[\s,.;:!?-]+$/g, '').replace(/^(?:(?:and|but|or|that|which|are|is|was|were|only|just|taken|shot|made|then)\b\s*)+/i, '').replace(/(?:\s*\b(?:and|but|or|of|with|from|in|at|on|by|near|only|just|taken|shot|made|the|that|which|were|was|are|is|i took|we took|i made|i shot))+$/i, '').replace(/\s+/g, ' ').trim();

/**
 * @param o { now, places, mine, names, south }
 * @returns { text: what is to be seen, not: [words], people: 'none' | 'some' | '', when, where, who: [{ id, name }], kind: 'screenshot' | '', order: 'new' | 'old' | '' }
 */
function understand(said, { now = Date.now(), places, mine = null, names = [] } = {}) {
  let t = tidy(String(said).slice(0, 300)).replace(/[‘’]/g, "'").replace(/[.!?]+$/, '');
  const q = { text: '', not: [], people: '', when: null, where: null, who: [], kind: '', order: '' };
  if (/\bscreen ?shots?\b/i.test(t)) q.kind = 'screenshot';
  if (/\bselfies?\b/i.test(t)) q.selfie = true;
  t = (LEAD.test(t) ? t.replace(LEAD, '') : t.replace(ASKING, '')).replace(/^(?:do i have|have i (?:got|taken)|did i (?:take|make)|are there|i have|i took)\b\s*/i, '').replace(LINK, '').replace(/^(?:only|just) (?:the )?(?:ones? |those )?/i, '').replace(LINK, '').replace(/^(?:ones?|those) (?=from|with|in|at|of|that|where)/i, '');
  // Keep the subjects of "our wedding photos" and "a kite and a rainbow in the same photo from 2020".
  t = t.replace(new RegExp(`(?<=\\S)\\s+(?:in (?:the same|one|a single|a) )?${PICS}(?=\\s*(?:$|,|\\b(?:from|in|at|of|with|without|taken|that|where)\\b))`, 'i'), '').replace(/^(?:our|my) (?=\S)/i, '');
  const order = /\b(?:the |my |our )?(newest|latest|most recent|recent|oldest|earliest|first)(?: ones?)?(?: first)?\b/i.exec(t);
  if (order && !/\bfirst (?:of|quarter|half|january|february|march|april|may|june|july|august|september|october|november|december|day|dance|step|time|birthday|class|communion)/i.test(t)) {
    q.order = /old|earl|first/i.test(order[1]) ? 'old' : 'new';
    t = t.replace(order[0], ' ');
  }
  t = t.replace(/\b(?:i|we|he|she|they)(?:'ve| have)? (?:took|taken|shot|made|snapped)\b/gi, ' ');
  // "Without people", "not in winter": taken out first, so that what is not wanted is never looked for.
  // "But not from Italy", "not in 2020"
  const but = /(?:,? ?\b(?:and |but )?)\b(?:not|except|other than)(?: the ones| those| ones)? ((?:taken |shot )?(?:from|in|at|near)\b.+)$/i.exec(t);
  if (but) {
    const time = when(but[1], now, { south: !!mine && mine.south }), spot = !time && places && place(but[1], places, mine);
    if (time || spot) {
      q.but = time ? { when: { spans: time.spans, label: time.label } } : { where: spot.where };
      t = t.slice(0, but.index);
    }
  }
  t = t.replace(/(?:\bwith )?\b(?:nobody|no ?-?one|empty of people)\b(?: (?:in|on|around)(?: (?:it|them|there))?)?/i, () => ((q.people = 'none'), ' '));
  // The list of places knows the country and not its south.
  t = t.replace(/\b(in|from) (?:the )?(?:(?:far )?(?:north|south|east|west)(?:-?(?:east|west))?|middle|center|centre|heart) of (?=(?:the )?\p{Lu})/giu, '$1 ').replace(/\b(in|from) (?:north|south|east|west|central)(?:-?(?:east|west))?ern (?=\p{Lu})/giu, '$1 ');
  t = t.replace(NOT, (all, what) => {
    if (new RegExp(`^${PEOPLE}(?: (?:in|on) (?:it|them))?$`, 'i').test(what.trim())) q.people = 'none';
    else if (!EMPTY.test(what)) q.not.push(clean(what));
    return ' ';
  });
  if (!q.people && new RegExp(`(?:^|\\b(?:with|of|showing|only)) (?:some |the |any )?${PEOPLE}\\b(?! \\p{L}+ing)|^(?:some )?people$`, 'iu').test(` ${t}`) && !/\b(?:crowds?|men|women|tourists)\b/i.test(t)) {
    q.people = 'some';
    t = t.replace(new RegExp(`(?:\\b(?:with|of|showing|only)\\s+)?(?:some |the |any )?\\b${PEOPLE}\\b(?: (?:in|on) (?:it|them))?`, 'i'), ' ');
  }
  // The place before the time, or "from May" would be looked for on the map.
  const time = when(t.replace(/\s+/g, ' '), now, { south: !!mine && mine.south });
  if (time) (t = time.rest), delete time.rest, (q.when = time);
  else {
    // A time that nobody can read is told, and never looked for as if it were on the photo.
    const left = unread(t);
    if (left) (t = left.rest), (q.unread = left.said);
  }
  const named = who(t, names);
  if (named.who.length) (q.who = named.who), (t = named.rest);
  // "Photos of Paris" may be from there, or show something like it; so may "our trip to Japan".
  const trip = /\b(?:trip|holiday|vacation|visit|travels?|flight|weekend|honeymoon|week|days?) (?:to|in) /i.exec(t);
  const only = places && !trip && /^[\p{L}.'’ -]{3,40}$/u.test(clean(t)) && !COMMON.has(plain(clean(t)).split(' ').at(-1)) && places.find(clean(t), mine);
  const spot = places && ((only && (only.kind !== 'town' || only.many >= 1 << 18 || /^\p{Lu}/u.test(clean(t))) && { where: { ...only, said: clean(t), soft: true }, rest: t }) || place(trip ? t.replace(trip[0], 'in ') : t, places, mine));
  if (spot) {
    q.where = spot.where;
    t = spot.rest;
  }
  t = clean(t);
  if (/^(?:me|us|myself|ourselves)$/i.test(t)) (q.people ||= 'some'), (t = '');
  if (!EMPTY.test(t)) q.text = t;
  if (q.selfie && !q.text) q.text = 'a selfie';
  return q;
}
const nothing = (q) => !q.text && !q.not.length && !q.people && !q.when && !q.where && !q.who.length && !q.kind && !q.order && !q.but;

/** One thing more about what is on the wall: "only from Italy", "without people", "and at night". What is new takes the place of the same kind. */
function joined(was, more) {
  const text = more.text && was.text && !was.text.toLowerCase().includes(more.text.toLowerCase()) ? `${was.text}, ${more.text}` : more.text || was.text;
  const { unread: _, ...base } = was;
  return { ...base, ...(more.unread && { unread: more.unread }), text, not: [...new Set([...was.not, ...more.not])], people: more.people || was.people, when: more.when || was.when, where: more.where || was.where, who: more.who.length ? [...was.who, ...more.who.filter((g) => !was.who.some((x) => x.id === g.id))] : was.who, kind: more.kind || was.kind, order: more.order || was.order, ...((more.but || was.but) && { but: more.but || was.but }) };
}

module.exports = { understand, joined, nothing, PICS, PEOPLE, clean };
