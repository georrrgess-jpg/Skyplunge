'use strict';
// Whether a food has something in it that somebody must not or will not eat. The same check goes over the
// cookbook, over recipes of the user's own and over what is in the fridge. When in doubt it says yes: a dish
// too few is a nuisance, a dish too many can hurt.
const GROUPS = {
  milk: 'milk|dairy|casein|caseinate|whey|butter|margarine|cream|creme|yogurt|yoghurt|kefir|cheese|parmesan|parmigiano|pecorino|romano|mozzarella|burrata|ricotta|mascarpone|feta|halloumi|paneer|cheddar|brie|camembert|gouda|gruyere|provolone|asiago|manchego|fontina|havarti|gorgonzola|roquefort|cotija|queso|ghee|lactalbumin|curds|lactose|buttermilk|custard|bechamel|alfredo|tzatziki|ranch|half and half|dulce de leche',
  egg: 'egg|albumen|albumin|ovalbumin|mayonnaise|mayo|aioli|hollandaise|meringue|custard|lysozyme|yolk|brioche|tartar sauce|ranch',
  wheat: 'wheat|bulgur|durum|semolina|spelt|seitan|farro|couscous|pasta|flour|breadcrumb|bread|noodle|tortilla|spaghetti|macaroni|penne|linguine|fettuccine|tagliatelle|lasagna|lasagne|ravioli|tortellini|orzo|gnocchi|ramen|udon|panko|cracker|pastry|pie crust|dough|pizza|bagel|bun|roll|baguette|ciabatta|brioche|croissant|crouton|pita|naan|matzo|soy sauce|teriyaki|hoisin|beer|biscuit|cookie|wrap',
  soy: 'soy|soya|soybean|tofu|tempeh|edamame|miso|tamari|shoyu|teriyaki|hoisin|ponzu|lecithin|bean curd|vegetable oil',
  peanut: 'peanut|groundnut|arachis|goober|satay',
  'tree nut': 'almond|walnut|pecan|cashew|macadamia|pistachio|hazelnut|filbert|pine nut|brazil nut|chestnut|coconut|marzipan|frangipane|praline|nutella|amaretto|nut butter|pesto|tree nut|mixed nut',
  sesame: 'sesame|tahini|benne|gingelly|til|sesamum|halva|halvah|gomasio|hummus|furikake|zaatar|za atar|dukkah',
  fish: 'fish|anchovy|anchovies|tuna|salmon|cod|tilapia|halibut|haddock|trout|sardine|mackerel|herring|snapper|bass|catfish|pollock|swordfish|mahi|bonito|surimi|caviar|roe|worcestershire|caesar|curry paste|kimchi',
  shellfish: 'shellfish|crustacean|shrimp|prawn|crab|lobster|krill|crayfish|crawfish|langoustine|scampi|oyster|clam|mussel|scallop|squid|calamari|octopus|surimi|curry paste|kimchi',
  gluten: 'gluten|barley|malt|rye|triticale|oats|oatmeal|worcestershire',
  legume: 'legume|chickpea|garbanzo|bean|lentil|pea|peanut|soy|tofu|edamame|hummus|dal',
  chickpea: 'chickpea|garbanzo|besan|gram flour|hummus',
  corn: 'corn|maize|polenta|cornstarch|cornmeal|popcorn|hominy|grits|masa',
  mustard: 'mustard|dijon|mayonnaise|curry powder|garam masala',
  celery: 'celery|celeriac',
  // Not allergies, but answers to the same question.
  meat: 'meat|meatball|chicken|turkey|duck|poultry|beef|steak|veal|brisket|pork|ham|bacon|sausage|lamb|mutton|venison|bison|liver|chorizo|prosciutto|pancetta|guanciale|salami|pepperoni|hot dog|lard|gelatin|gelatine',
  pork: 'pork|ham|bacon|sausage|chorizo|prosciutto|pancetta|guanciale|salami|pepperoni|hot dog|lard|gelatin|gelatine',
  poultry: 'poultry|chicken|turkey|duck',
  cheese: 'cheese|parmesan|mozzarella|feta|halloumi|paneer|cheddar|ricotta|brie|gouda|gruyere',
  honey: 'honey',
};
const NAMES = Object.fromEntries(Object.entries(GROUPS).map(([key, words]) => [key, words.split('|')]));
// These are only meant when they are called by their name: whoever avoids lentils may well eat peas.
const BY_NAME = new Set(['legume', 'meat', 'pork', 'poultry', 'cheese']);
const MEANS = {
  celiac: ['wheat', 'gluten'], coeliac: ['wheat', 'gluten'], gluten: ['wheat', 'gluten'], nut: ['peanut', 'tree nut'], seafood: ['fish', 'shellfish'],
  vegetarian: ['meat', 'fish', 'shellfish'], vegan: ['meat', 'fish', 'shellfish', 'milk', 'egg', 'honey'], pescatarian: ['meat'],
};
// Bought in a pack, these have more in them than their name says. Only the label knows, so they count as if they had it.
const HIDDEN = [
  ['bread|bun|roll|naan|pita|bagel|baguette|ciabatta|crouton|pizza|dough', ['milk', 'soy', 'egg', 'sesame', 'tree nut', 'peanut']],
  ['breadcrumb|panko|cracker|pastry|pie crust', ['milk', 'soy', 'egg', 'sesame']],
  ['pasta|spaghetti|noodle|lasagna|lasagne|macaroni|gnocchi|ravioli|tortellini', ['egg']], ['gnocchi|ravioli|tortellini|flour tortilla|wrap', ['milk', 'soy']],
  ['sausage|meatball|hot dog|chorizo|salami|pepperoni', ['milk', 'soy', 'wheat', 'gluten', 'egg', 'mustard', 'celery']],
  ['broth|stock|bouillon', ['milk', 'soy', 'wheat', 'gluten', 'celery']], ['chocolate|granola', ['milk', 'soy', 'tree nut', 'peanut', 'gluten']],
  ['mayonnaise|mayo|dressing|ranch', ['soy', 'egg', 'mustard']], ['dressing', ['milk']], ['hoisin|satay', ['sesame', 'peanut', 'wheat', 'gluten', 'soy']], ['oyster sauce|margarine|miso', ['soy', 'wheat', 'gluten']],
];
// Words that sound like one thing and are another.
const LOOKALIKE = [
  [/\b(coconut|almond|cashew|oat|rice|soy|soya|hemp) (?:milk|cream|yogurt|yoghurt|butter)\b/g, '$1'], [/\b(peanut|almond|cashew|nut|cocoa|apple) butter\b/g, '$1'],
  [/\bbutter (beans?|lettuce)\b/g, '$1'], [/\bcream of tartar\b/g, 'tartar'], [/\b(rice|glass|shirataki) noodles?\b/g, '$1'], [/\bcorn starch\b/g, 'cornstarch'],
  [/\bwater chestnuts?\b/g, 'water vegetable'], [/\b(?:king )?oyster (mushrooms?)\b/g, '$1'], [/\b(almond|coconut|rice|corn|chickpea|tapioca|potato|buckwheat) flour\b/g, '$1'], [/\bgoat cheese\b/g, 'cheese'], [/\bgluten free (\w+)\b/g, (all, what) => (/^(?:oats?|oatmeal)$/.test(what) ? all : what === 'soy' || what === 'tamari' ? 'tamari' : 'substitute')],
];

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const terms = (s) => String(s || '').split(/[,;\n/]+|\band\b/i).map((t) => norm(t).replace(/^(?:no|any|all|every|free of|allergic to|allergy to|i avoid|avoid|i am|im|i cannot eat|i can t eat) /, '').replace(/ (?:free|allergy|allergies|intolerance|intolerant)$/, '')).filter(Boolean);
const made = new Map();
/** One of these words in this text, also in the plural. */
function has(s, words) {
  let re = made.get(words);
  if (!re) made.set(words, re = new RegExp(`(?:^| )(?:${words})(?:es|s)?(?: |$)`));
  return re.test(s);
}
const real = (food) => LOOKALIKE.reduce((s, [re, to]) => s.replace(re, to), food);

/** The groups that somebody means who writes this word. */
function meant(avoid, loose) {
  const named = Object.keys(MEANS).filter((k) => (k === 'nut' ? /^nuts?$/.test(avoid) : has(avoid, k))).flatMap((k) => MEANS[k]);
  if (named.length) return named;
  return Object.keys(NAMES).filter((key) => has(avoid, key) || (key === 'milk' && has(avoid, 'dairy|lactose')) || (!loose && !BY_NAME.has(key) && has(avoid, GROUPS[key])));
}

/**
 * @param name a food, or a whole line of a recipe
 * @param text what is to be avoided, with commas
 * @param hidden false: only what is in it by its nature, which is enough for somebody who eats no meat
 * @param loose for what they merely don't like: who dislikes tuna may still want salmon
 * @returns the one of their words that it goes against, or ''
 */
function hit(name, text, { hidden = true, loose = false } = {}) {
  const whole = norm(name), food = real(whole);
  if (!food) return '';
  for (const avoid of terms(text)) {
    if (has(food, avoid) || has(avoid, food) || (avoid.includes(' ') && has(whole, avoid))) return avoid;
    for (const key of meant(avoid, loose)) {
      if (has(food, GROUPS[key])) return avoid;
      if (hidden && !loose && HIDDEN.some(([foods, groups]) => groups.includes(key) && has(food, foods))) return avoid;
    }
  }
  return '';
}

/** The words among these that stand for no group: they are looked for just as they are written, and that has to be said. */
const unknown = (text, foods = []) => terms(text).filter((t) => !meant(t).length && !foods.some((f) => has(norm(f), t) || has(t, norm(f))));

// The usual ones, for buttons to press. The words are those of the check.
const USUAL = ['Milk', 'Eggs', 'Wheat', 'Gluten', 'Soy', 'Peanuts', 'Tree nuts', 'Sesame', 'Fish', 'Shellfish'];
module.exports = { hit, unknown, terms, norm, USUAL, GROUPS: NAMES };
