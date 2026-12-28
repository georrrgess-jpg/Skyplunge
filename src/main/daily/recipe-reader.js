'use strict';
// Makes a recipe of the user's own out of a web page, the words on a photo or what they have typed. All of it
// happens on this PC and costs nothing. What comes out is a proposal: it is shown and can be changed before it is kept.
const { FOOD } = require('./recipes');
const { norm } = require('./allergens');

const MOST = { items: 60, steps: 40 };
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', deg: '°', frac12: '½', frac14: '¼', frac34: '¾', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', eacute: 'é', egrave: 'è', ntilde: 'ñ', hellip: '…' };
const decode = (s) => s.replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|(\w{2,8}));/gi, (all, n, hex, name) => {
  const code = n ? +n : hex ? parseInt(hex, 16) : 0;
  return code ? (code < 0x110000 ? String.fromCodePoint(code) : '') : NAMED[name.toLowerCase()] ?? all;
});
/** Words without markup. Pages often have it packed twice. */
const plain = (s, most = 600) => decode(decode(String(s ?? '').slice(0, most * 6)).replace(/<br\s*\/?>|<\/(?:p|li|div)>/gi, '\n').replace(/<[^>]{0,800}>/g, ' ')).replace(/[^\S\n]+/g, ' ').trim().slice(0, most);
const flat = (s, most) => plain(s, most).replace(/\s+/g, ' ').trim();

// --- one line of the ingredients -------------------------------------------------------------------
const GLYPHS = { '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8, '⅕': 1 / 5, '⅙': 1 / 6 };
const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5 };
const UNITS = [['cup', 'cups?|c\\.?'], ['tbsp', 'tablespoons?|tbsps?\\.?|tbs\\.?|T'], ['tsp', 'teaspoons?|tsps?\\.?|t'], ['lb', 'pounds?|lbs?\\.?'], ['oz', '(?:fluid )?ounces?|(?:fl\\.? )?oz\\.?'], ['g', 'grams?|g'], ['kg', 'kilograms?|kg'],
  ['ml', 'milliliters?|millilitres?|ml'], ['l', 'liters?|litres?|l'], ['clove', 'cloves?'], ['can', 'cans?|tins?'], ['slice', 'slices?'], ['pinch', 'pinch(?:es)?'], ['bunch', 'bunch(?:es)?'], ['stick', 'sticks?'], ['pack', 'packages?|packets?|pkgs?\\.?|packs?|bags?|jars?|box(?:es)?'], ['link', 'links?'], ['piece', 'pieces?'], ['sprig', 'sprigs?'], ['stalk', 'stalks?|ribs?'], ['head', 'heads?']]
  .map(([unit, words]) => [unit, new RegExp(`^(?:${words})(?=[\\s,)]|$)`, unit === 'tbsp' || unit === 'tsp' ? '' : 'i')]);
const TO = { 'tsp>tbsp': 1 / 3, 'tbsp>tsp': 3, 'cup>tbsp': 16, 'tbsp>cup': 1 / 16, 'cup>tsp': 48, 'tsp>cup': 1 / 48, 'oz>lb': 1 / 16, 'lb>oz': 16, 'g>oz': 1 / 28.35, 'g>lb': 1 / 453.6, 'kg>lb': 2.205, 'kg>oz': 35.27, 'ml>cup': 1 / 240, 'l>cup': 4.17, 'ml>tbsp': 1 / 15, 'stick>tbsp': 8 };

function amount(s) {
  const one = '(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*\\s?[½⅓⅔¼¾⅛⅜⅝⅞⅕⅙]|\\d+(?:[.,]\\d+)?)';
  const m = new RegExp(`^(${one})(?:\\s*(?:-|–|to|or)\\s*(${one}))?`, 'i').exec(s) || /^(a|an|one|two|three|four|five|six|half)(?=\s)/i.exec(s);
  if (!m) return [null, s];
  const value = (t) => {
    if (WORDS[t.toLowerCase()]) return WORDS[t.toLowerCase()];
    const glyph = /[½⅓⅔¼¾⅛⅜⅝⅞⅕⅙]/.exec(t)?.[0], [whole, part] = glyph ? [t.replace(glyph, ''), GLYPHS[glyph]] : /\//.test(t) ? [/^(\d+)\s/.exec(t)?.[1], (([a, b]) => a / b)(t.trim().split(/\s+/).at(-1).split('/'))] : [t.replace(',', '.'), 0];
    return (Number(whole) || 0) + (Number.isFinite(part) ? part : 0);
  };
  return [value(m[2] || m[1]), s.slice(m[0].length).trim()]; // of "2 to 3" the larger, so that there is enough
}

const LASTS = Object.keys(FOOD).map((name) => [name, norm(name)]).sort((a, b) => b[1].length - a[1].length);
const ALSO = { 'spaghetti': 'pasta', 'penne': 'pasta', 'linguine': 'pasta', 'fettuccine': 'pasta', 'macaroni': 'pasta', 'scallion': 'green onion', 'spring onion': 'green onion', 'garbanzo bean': 'chickpeas', 'chicken thigh': 'chicken thighs', 'parmesan cheese': 'parmesan', 'cheddar cheese': 'cheddar', 'mozzarella cheese': 'mozzarella', 'feta cheese': 'feta', 'plain yogurt': 'yogurt', 'greek yogurt': 'yogurt', 'red pepper': 'bell pepper', 'courgette': 'zucchini', 'aubergine': 'eggplant', 'coriander leaf': 'cilantro', 'all purpose flour': 'flour', 'whipping cream': 'heavy cream', 'garlic clove': 'garlic', 'clove garlic': 'garlic', 'basil leaf': 'basil', 'egg': 'eggs', 'button mushroom': 'mushrooms' };
const single = (s) => s.replace(/\b(\w{2,})(?:oes)\b/g, '$1o').replace(/\bleaves\b/g, 'leaf').replace(/\b(\w{3,}[^s\s])s\b/g, '$1');
/** The food of the cookbook that these words name, by how they end: "large yellow onion" is an onion, "onion powder" is not. */
function known(words) {
  const s = single(norm(words));
  for (const [name, plainName] of [...Object.entries(ALSO).map(([k, v]) => [v, k]), ...LASTS]) {
    const last = single(plainName);
    if (s === last || s.endsWith(` ${last}`)) return name === 'flour' && /\b(?:almond|coconut|rice|corn|chickpea|rye|buckwheat|oat)\b/.test(s) || name === 'rice' && /cauliflower/.test(s) || name === 'butter' && /peanut|almond|apple|cocoa|nut/.test(s) || name === 'milk' && /coconut|almond|soy|oat|condensed|evaporated/.test(s) ? null : name;
  }
  return null;
}

/** "1 1/2 cups long-grain rice, rinsed" → what it is, how much of it, and the food of the cookbook that it is. */
function item(line) {
  const text = flat(line, 200).replace(/^[-•*▢◻☐□·–\s]+/, '');
  if (!text) return null;
  let [n, rest] = amount(text), unit = '';
  const size = /^\((\d[^)]{0,40})\)\s*/.exec(rest) || /^(\d+(?:\.\d+)?[- ]?(?:oz|ounce|g|ml)\.?)\s+(?=can|jar|pack|bag|box|tin)/i.exec(rest); // 1 (15 oz) can
  if (size) rest = rest.slice(size[0].length);
  if (n !== null) for (const [name, re] of UNITS) {
    const m = re.exec(rest);
    if (!m) continue;
    unit = name;
    rest = rest.slice(m[0].length).replace(/^\s*\([^)]{0,60}\)/, '').replace(/^\s*of\s+/i, ' ').trim();
    break;
  }
  const name = rest.replace(/\([^)]*\)/g, ' ').split(/,| - | – |;/)[0].replace(/\b(?:large|small|medium|fresh|freshly|ripe|chopped|minced|diced|sliced|grated|shredded|crushed(?! tomatoes)|peeled|cooked|canned|boneless|skinless|kosher|to taste|for serving|optional|about|extra[- ]virgin|packed|heaping|finely|roughly|thinly|divided)\b/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || text.slice(0, 60);
  let food = known(name), each = n;
  const aisle = food && FOOD[food].aisle;
  if (food && n !== null) {
    const want = FOOD[food].unit, by = unit === want || (!unit && !want) ? 1 : TO[`${unit}>${want}`] ?? (!unit && ['clove', 'link', 'can'].includes(want) ? 1 : null);
    if (by === null) food = null;
    else { each = n * by; unit = want; }
  }
  return { text, name: food || name.toLowerCase(), amount: each, unit, ...(aisle && { aisle }), ...(food && { food }) };
}

// --- a whole recipe -------------------------------------------------------------------------------
const minutesOf = (s) => {
  const t = String(s || ''), iso = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+(?:\.\d+)?)M)?/i.exec(t.trim());
  if (iso && /\d/.test(iso[0])) return Math.round((+iso[1] || 0) * 1440 + (+iso[2] || 0) * 60 + (+iso[3] || 0));
  const h = /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i.exec(t), m = /(\d+)\s*(?:minutes?|mins?|m)\b/i.exec(t);
  return Math.round((h ? h[1] * 60 : 0) + (m ? +m[1] : 0));
};
/** What it is cooked with, by the words of the steps. */
function gearOf(steps) {
  const s = steps.join(' ').toLowerCase();
  if (/\b(?:oven|bake|baked|roast|broil|broiler)\b/.test(s)) return 'oven';
  if (/\bmicrowave\b/.test(s) && !/\b(?:skillet|saucepan|pan|pot|stove)\b/.test(s)) return 'microwave';
  return /\b(?:skillet|saucepan|frying pan|pan|pot|wok|stove|boil|simmer|fry|saut[eé]|griddle|grill|heat the oil)\b/.test(s) ? 'pan' : 'bowl';
}
const clean = (step) => flat(step, 700).replace(/^(?:step\s*)?\d{1,2}\s*[.):-]\s*/i, '').replace(/^step \d{1,2}\s*/i, '');

/** The checked form of a recipe, whoever wrote it. Throws what is missing, in words for the user. */
function complete({ name, servings, minutes, gear, items = [], steps = [], from } = {}) {
  const title = flat(name, 90), lines = items.map((x) => (typeof x === 'string' ? x : x?.text)).map((x) => item(x || '')).filter(Boolean).slice(0, MOST.items);
  const work = steps.map(clean).filter(Boolean).slice(0, MOST.steps);
  if (!title) throw Error('Give the recipe a name.');
  if (!lines.length) throw Error('Write down at least one ingredient, one on each line.');
  if (!work.length) throw Error('Write down at least one step, one on each line.');
  const people = Math.min(40, Math.max(1, Math.round(+servings) || 4));
  return { name: title, servings: people, minutes: Math.min(1440, Math.max(1, Math.round(+minutes) || 30)), gear: ['bowl', 'pan', 'microwave', 'oven'].includes(gear) ? gear : gearOf(work),
    items: lines, steps: work, ...(from && { from: flat(from, 120) }) };
}

function* walk(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 8) return;
  if (Array.isArray(node)) { for (const x of node.slice(0, 200)) yield* walk(x, depth + 1); return; }
  yield node;
  for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'hasPart']) yield* walk(node[key], depth + 1);
}
const stepsOf = (x) => {
  if (typeof x === 'string') {
    const lines = plain(x, 12000).split(/\n+/).map((s) => s.trim()).filter(Boolean);
    return lines.length > 1 ? lines : lines.flatMap((s) => s.split(/(?<=[.!])\s+(?=\d{1,2}[.)]\s)/));
  }
  if (Array.isArray(x)) return x.flatMap(stepsOf);
  if (x?.itemListElement) return stepsOf(x.itemListElement);
  return x?.text || x?.name ? [flat(x.text || x.name, 700)] : [];
};

/** The recipe that a page describes for search engines, which nearly every recipe site does. @returns null when there is none */
function fromPage(html, url = '') {
  for (const [, body] of String(html).matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([^]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(body.trim().replace(/^<!--|-->$/g, '').replace(/[\u0000-\u001f]+/g, ' ')); } catch { continue; }
    for (const r of walk(data)) {
      if (![r['@type']].flat().some((t) => /(?:^|\/)Recipe$/i.test(String(t)))) continue;
      const items = [r.recipeIngredient || r.ingredients || []].flat().map((x) => flat(x, 200)).filter(Boolean), steps = stepsOf(r.recipeInstructions);
      if (!items.length || !steps.length) continue;
      const people = [r.recipeYield].flat().map((y) => /\d+/.exec(String(y))?.[0]).find(Boolean);
      return { name: flat(r.name, 90), servings: +people || 4, minutes: minutesOf(r.totalTime) || minutesOf(r.prepTime) + minutesOf(r.cookTime) || 0, items, steps: steps.map(clean).filter(Boolean), from: URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : '' };
    }
  }
  return null;
}

const HEADS = {
  items: /^(?:the )?(?:ingredients?|what you(?:’|'|)ll need|you will need|shopping list)(?: \(.{0,40}\)| for .{1,40})?:?$/i,
  steps: /^(?:instructions?|directions?|method|preparation|steps|how to make(?: it| .{1,40})?|cooking instructions):?$/i,
  end: /^(?:(?:recipe |cook(?:’|')?s )?notes?|tips?|nutrition(?:al)?(?: facts| information)?|storage|reviews?|comments?(?: \(\d+\))?|related(?: recipes)?|you may also like|more recipes|leave a (?:comment|reply)|equipment|faqs?|did you make this.*|video|share|print|tags?):?$/i,
};
const LINE = /^[-•*▢◻☐□·\s]*(?:\d|[½⅓⅔¼¾⅛]|(?:a|an|one|two|three|half|pinch|handful)\s)/i;

/** The same out of loose words: a photo, a copied text, a page that says nothing for machines. */
function fromText(text, { title = '' } = {}) {
  const lines = String(text || '').slice(0, 200000).split(/\r?\n/).map((s) => s.replace(/[^\S\n]+/g, ' ').trim()).filter(Boolean);
  const start = lines.findIndex((l) => HEADS.items.test(l)), out = { items: [], steps: [] };
  let where = '';
  for (const l of start < 0 ? [] : lines.slice(start)) {
    if (HEADS.items.test(l)) { if (where !== 'steps') where = 'items'; continue; }
    if (HEADS.steps.test(l)) { where = 'steps'; continue; }
    if (HEADS.end.test(l)) { if (out.steps.length) break; if (where !== 'items') where = ''; continue; }
    if (!where || /^(?:advertisement|jump to recipe|save|cook mode|1x|2x|3x|us customary|metric)$/i.test(l)) continue;
    out[where].push(l);
  }
  if (start < 0) {
    // Nothing is headed: lines that begin with an amount are ingredients, sentences after them are steps.
    const first = lines.findIndex((l) => LINE.test(l) && !/^\d{1,2}[.)]\s/.test(l) && l.length < 90);
    if (first >= 0) for (const l of lines.slice(first)) (LINE.test(l) && !/^\d{1,2}[.)]\s/.test(l) && l.length < 90 && !out.steps.length ? out.items : out.steps).push(l);
  }
  // A step runs on over several lines of a photo until a line ends with a full stop or the next number comes.
  const steps = [];
  for (const l of out.steps) {
    if (/^(?:step\s*)?\d{1,2}[.):]?$/i.test(l)) { steps.push(''); continue; }
    const last = steps.at(-1);
    if (last !== undefined && (last === '' || (!/[.!?:]$/.test(last) && !/^(?:step\s*)?\d{1,2}[.)]/i.test(l)))) steps[steps.length - 1] = `${last} ${l}`.trim();
    else steps.push(l);
  }
  // The numbers of the steps, when a photo has lost the dots behind them.
  if (steps.length > 1 && steps.every((s, i) => new RegExp(`^${i + 1}\\s+\\p{Lu}`, 'u').test(s))) for (const i of steps.keys()) steps[i] = steps[i].replace(/^\d+\s+/, '');
  const items = [];
  for (const l of out.items) {
    if (items.length && /^[a-z(]/.test(l) && !LINE.test(l) && items.at(-1).length > 24) items[items.length - 1] += ` ${l}`; // the rest of a long line
    else items.push(l.replace(/^[-•*▢◻☐□·\s]+/, ''));
  }
  const all = lines.join('\n'), before = lines.slice(0, start < 0 ? 4 : start);
  const people = /\b(?:serves|servings?|yields?|makes|portions)\b\s*:?\s*(\d{1,2})/i.exec(all)?.[1] || /\b(\d{1,2})\s+(?:servings|portions|people)\b/i.exec(all)?.[1];
  const time = /\btotal(?: time)?\b\s*:?\s*((?:\d+\s*(?:hours?|hrs?|h|minutes?|mins?|m)\b\s*)+)/i.exec(all)?.[1] || /\b(?:ready in|takes)\b\s*:?\s*((?:\d+\s*(?:hours?|hrs?|minutes?|mins?)\b\s*)+)/i.exec(all)?.[1];
  const name = (title || before.find((l) => l.length > 3 && l.length < 80 && !/^(?:serves|servings|prep|cook|total|by |home|menu|search|skip)\b/i.test(l) && !LINE.test(l)) || '').replace(/\s+[|–—-]\s+[^|–—-]*$/, '');
  return { name: flat(name, 90), servings: +people || 4, minutes: minutesOf(time), items: items.map((s) => flat(s, 200)).filter(Boolean).slice(0, MOST.items), steps: steps.map(clean).filter((s) => s.length > 3).slice(0, MOST.steps) };
}

module.exports = { fromPage, fromText, complete, item, gearOf, minutesOf };
