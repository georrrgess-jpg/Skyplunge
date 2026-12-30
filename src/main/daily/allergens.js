'use strict';
// Whether a food has something in it that somebody must not or will not eat. The same check goes over the
// cookbook, over recipes of the user's own and over what is in the fridge. When in doubt it says yes: a dish
// too few is a nuisance, a dish too many can hurt.
const GROUPS = {
  milk: 'milk|dairy|casein|caseinate|whey|butter|margarine|cream|creme|yogurt|yoghurt|kefir|cheese|parmesan|parmigiano|pecorino|romano|mozzarella|burrata|ricotta|mascarpone|feta|halloumi|paneer|cheddar|brie|camembert|gouda|gruyere|provolone|asiago|manchego|fontina|havarti|gorgonzola|roquefort|cotija|queso|ghee|lactalbumin|curds|lactose|buttermilk|custard|bechamel|alfredo|tzatziki|ranch|half and half|dulce de leche|chevre|labneh|labne|skyr|quark|stilton|emmental|emmentaler|comte|raclette|edam|colby|monterey jack|pepper jack|gelato|raita|lassi|ganache|beurre blanc|roux|pesto',
  egg: 'egg|albumen|albumin|ovalbumin|mayonnaise|mayo|aioli|hollandaise|meringue|custard|lysozyme|yolk|brioche|tartar sauce|ranch|macaron|macaroon|amaretti|bearnaise|carbonara|omelet|omelette|frittata|quiche|eggnog',
  wheat: 'wheat|bulgur|durum|semolina|spelt|seitan|farro|couscous|pasta|flour|breadcrumb|bread|noodle|tortilla|spaghetti|macaroni|penne|linguine|fettuccine|tagliatelle|lasagna|lasagne|ravioli|tortellini|orzo|gnocchi|ramen|udon|panko|cracker|pastry|pie crust|dough|pizza|bagel|bun|roll|baguette|ciabatta|brioche|croissant|crouton|pita|naan|matzo|soy sauce|teriyaki|hoisin|beer|biscuit|cookie|wrap|phyllo|filo|sourdough|focaccia|rigatoni|fusilli|farfalle|pappardelle|bucatini|vermicelli|cannelloni|manicotti|ziti|orecchiette|wonton|gyoza|dumpling|soba|kamut|einkorn|emmer|freekeh|farina|roux|challah|chapati|roti|paratha|pretzel|pancake|waffle|doughnut|donut|tempura',
  soy: 'soy|soya|soybean|tofu|tempeh|edamame|miso|tamari|shoyu|teriyaki|hoisin|ponzu|lecithin|bean curd|vegetable oil|natto|yuba|okara|tvp|textured vegetable protein|doenjang|gochujang',
  peanut: 'peanut|groundnut|arachis|goober|satay',
  'tree nut': 'almond|walnut|pecan|cashew|macadamia|pistachio|hazelnut|filbert|pine nut|brazil nut|chestnut|coconut|marzipan|frangipane|praline|nutella|amaretto|nut butter|pesto|tree nut|mixed nut|treenut|pinenut|brazilnut|pignoli|pinon|gianduja|romesco|macaron|macaroon|amaretti|baklava|nougat|orgeat',
  sesame: 'sesame|tahini|benne|gingelly|til|sesamum|halva|halvah|gomasio|hummus|furikake|zaatar|za atar|dukkah|gomashio',
  fish: 'fish|anchovy|anchovies|tuna|salmon|cod|tilapia|halibut|haddock|trout|sardine|mackerel|herring|snapper|bass|catfish|pollock|swordfish|mahi|bonito|surimi|caviar|roe|worcestershire|caesar|curry paste|kimchi|dashi|katsuobushi|nam pla|nuoc mam|nuoc cham|monkfish|whitefish|xo sauce|sole|flounder|perch|pike|eel|unagi|grouper|turbot|hake|barramundi|branzino|lox',
  shellfish: 'shellfish|crustacean|shrimp|prawn|crab|lobster|krill|crayfish|crawfish|langoustine|scampi|oyster|clam|mussel|scallop|squid|calamari|octopus|surimi|curry paste|kimchi|shell fish|cuttlefish|xo sauce|mollusc|mollusk|cockle|whelk|abalone|conch|escargot',
  gluten: 'gluten|barley|malt|rye|triticale|oat|oatmeal|muesli|worcestershire',
  legume: 'legume|chickpea|garbanzo|bean|lentil|pea|peanut|soy|tofu|edamame|hummus|dal',
  chickpea: 'chickpea|garbanzo|besan|gram flour|hummus',
  corn: 'corn|maize|polenta|cornstarch|cornmeal|popcorn|hominy|grits|masa',
  mustard: 'mustard|dijon|mayonnaise|curry powder|garam masala',
  celery: 'celery|celeriac',
  chili: 'chili|chilli|chile|cayenne|jalapeno|habanero|serrano|chipotle|sriracha|gochujang|curry paste',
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
  ['mayonnaise|mayo|dressing|ranch', ['soy', 'egg', 'mustard']], ['dressing', ['milk']], ['nut', ['peanut', 'tree nut']], ['nutella|gianduja|praline|nougat', ['milk', 'soy', 'peanut']], ['romesco', ['wheat', 'gluten']],
  ['mole|pad thai|kung pao', ['peanut', 'tree nut', 'sesame', 'soy', 'fish']], ['sushi', ['fish', 'shellfish', 'egg', 'soy', 'wheat', 'sesame']], ['pancake|waffle|doughnut|donut|dumpling|wonton', ['milk', 'egg', 'soy']], ['salsa|curry powder', ['chili']], ['hoisin|satay', ['sesame', 'peanut', 'wheat', 'gluten', 'soy']], ['oyster sauce|margarine|miso', ['soy', 'wheat', 'gluten']],
];
// Words that sound like one thing and are another. What is left must still name all that is in the food.
const LOOKALIKE = [
  // The words alone. What they say about flour and bread is for `grainless`.
  [/(?<!\b(?:not|non) )\bgluten free\b/g, ' '],
  [/\b(coconut|almond|cashew|oat|rice|soy|soya|hemp) (?:milk|cream|yogurt|yoghurt|butter)\b/g, '$1'], [/\b(peanut|almond|cashew|nut|cocoa|apple) butter\b/g, '$1'],
  [/\bbutter (beans?|lettuce)\b/g, '$1'], [/\bcream of tartar\b/g, 'tartar'], [/\b(rice|glass|shirataki) (?:noodles?|vermicelli)\b/g, '$1'], [/\bcorn starch\b/g, 'cornstarch'], [/\bsushi rice\b/g, 'rice'], [/\bcherry (tomato(?:es)?)\b/g, '$1'],
  [/\bwater chestnuts?\b/g, 'water vegetable'], [/\b(?:king oyster|oyster|chestnut) (mushrooms?)\b/g, '$1'], [/\b(pine|brazil|tree) (nuts?)\b/g, '$1$2'],
  [/\b(almond|coconut|rice|corn|chickpea|tapioca|potato|buckwheat|peanut|walnut|hazelnut|cashew|cassava|soy|oat) flour\b/g, '$1'],
];
// "Gluten free" takes the wheat out of what is made with wheat, and takes nothing else out of anything: the peanut
// butter keeps its peanuts, and the bread the egg that such bread often has. Oats and barley are not among these.
const MADE_WITH = 'pasta|flour|breadcrumb|bread|noodle|tortilla|spaghetti|macaroni|penne|linguine|fettuccine|tagliatelle|lasagna|lasagne|ravioli|tortellini|orzo|gnocchi|ramen|udon|soba|rigatoni|fusilli|farfalle|couscous|panko|cracker|pastry|pie crust|dough|pizza|bagel|bun|roll|baguette|ciabatta|focaccia|sourdough|brioche|croissant|crouton|pita|naan|biscuit|cookie|wrap|pretzel|pancake|waffle|doughnut|donut|phyllo|filo|wonton|dumpling|roux|(?:soy|teriyaki|hoisin|oyster|worcestershire) sauce|teriyaki|hoisin|worcestershire|miso|beer|sausage|meatball|hot dog|chorizo|salami|pepperoni|broth|stock|bouillon|chocolate|margarine';
const BESIDE = 'all purpose|plain|self rising|self raising|white|brown|whole grain|multigrain|seeded|sandwich|sliced|toasted|dry|dried|fresh|frozen|cooked|elbow|burger|hamburger|puff|corn|rice|almond|coconut|buckwheat|chickpea|lentil|quinoa|potato|peanut|butter|chip|sugar|ginger|dark|milk|light|chicken|beef|vegetable|pork|turkey|italian|egg';
const WHEATLESS = new RegExp(`(?<!\\b(?:not|non) )\\bgluten free (?:(?:${BESIDE}|(?:${MADE_WITH})s?) )*(?:${MADE_WITH})(?:es|s)?(?= |$)`, 'g');
const MADE = new RegExp(`\\b(?:${MADE_WITH})(?:es|s)?\\b`, 'g');

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const terms = (s) => String(s || '').split(/[,;\n/()&+]+|\.(?!\d)|\b(?:and|or|plus)\b/i).map((t) => norm(t)
  .replace(/^(?:(?:no|any|all|every|(?:any |all )?(?:kinds?|types?|sorts?) of|free of|allergic to|allergy to|i avoid|avoid|i am|im|i can ?(?:no|)t (?:eat|have)|i don t eat|anything with|foods? with|raw|cooked|fresh) )+/, '')
  .replace(/(?: (?:free|allergy|allergies|intolerance|intolerant|products?))+$/, '')).filter(Boolean);
const made = new Map();
/** One of these words in this text, also in the plural: onions, potatoes, cherries. */
function has(s, words) {
  let re = made.get(words);
  if (!re) made.set(words, re = new RegExp(`(?:^| )(?:${words.replace(/([^aeiou\W])y(?=\||$)/g, '$1(?:y|ies)')})(?:es|s)?(?: |$)`));
  return re.test(s);
}
/** The same word for one of them. A few too many are tried, since only a real word is found in a food. */
function forms(word) {
  // Salt and pepper go into nearly everything, and who writes "peppers" does not mean that.
  if (word === 'peppers') return 'peppers|(?<!\\b(?:salt|salt and|black|white|ground|cracked) )pepper';
  if (word === 'greens' || !/[^s]s$/.test(word)) return word;
  const all = [word, word.slice(0, -1)];
  if (/(?:[osxz]|ch|sh)es$/.test(word)) all.push(word.slice(0, -2));
  if (/ies$/.test(word)) all.push(`${word.slice(0, -3)}y`);
  if (/ves$/.test(word)) all.push(`${word.slice(0, -3)}f`);
  return all.join('|');
}
const plainly = (food) => LOOKALIKE.reduce((s, [re, to]) => s.replace(re, to), food).replace(/ +/g, ' ').trim();
/** What the food says, and the same for somebody who asks about wheat. A comma parts two foods: "rice, milk" is no rice milk. */
function real(name) {
  const parts = String(name || '').split(/[,;:()\n]+/).map(norm).filter(Boolean);
  const all = (f) => parts.map(f).filter(Boolean).join(' ');
  const food = all(plainly);
  return { food, grain: parts.some((p) => p.includes('gluten free')) ? all((p) => plainly(p.replace(WHEATLESS, (s) => s.replace(MADE, ' ')))) : food };
}

/** The groups that somebody means who writes this word. */
function meant(avoid, loose) {
  const anyNut = / nuts? /.test(` ${avoid} `) && !has(avoid.replace(/\bmixed nuts?\b/, 'nut'), GROUPS['tree nut']);
  const named = Object.keys(MEANS).filter((k) => (k === 'nut' ? anyNut : has(avoid, k))).flatMap((k) => MEANS[k]);
  return [...new Set([...named, ...Object.keys(NAMES).filter((key) => has(avoid, key) || (key === 'milk' && has(avoid, 'dairy|lactose')) || (!loose && !BY_NAME.has(key) && has(avoid, GROUPS[key])))])];
}

/**
 * @param name a food, or a whole line of a recipe
 * @param text what is to be avoided, with commas
 * @param hidden false: only what is in it by its nature, which is enough for somebody who eats no meat
 * @param loose for what they merely don't like: who dislikes tuna may still want salmon
 * @returns the one of their words that it goes against, or ''
 */
function hit(name, text, { hidden = true, loose = false } = {}) {
  const whole = norm(name), { food, grain } = real(name);
  if (!food) return '';
  for (const avoid of terms(text)) {
    const words = forms(avoid);
    // Who leaves the olives on the plate still cooks with the oil. Who is allergic to them does not.
    if (loose && avoid === 'olives' && / oil$/.test(whole)) continue;
    if (has(food, words) || (food.length <= avoid.length && has(avoid, food)) || (avoid.includes(' ') && has(whole, words))) return avoid;
    for (const key of meant(avoid, loose)) {
      const said = key === 'wheat' || key === 'gluten' ? grain : food;
      if (has(said, GROUPS[key])) return avoid;
      if (hidden && !loose && HIDDEN.some(([foods, groups]) => groups.includes(key) && has(said, foods))) return avoid;
    }
  }
  return '';
}

/** The words among these that stand for no group: they are looked for just as they are written, and that has to be said. */
const unknown = (text, foods = []) => terms(text).filter((t) => !meant(t).length && !foods.some((f) => has(norm(f), forms(t)) || has(t, norm(f))));

// The usual ones, for buttons to press. The words are those of the check.
const USUAL = ['Milk', 'Eggs', 'Wheat', 'Gluten', 'Soy', 'Peanuts', 'Tree nuts', 'Sesame', 'Fish', 'Shellfish'];
module.exports = { hit, unknown, terms, norm, USUAL, GROUPS: NAMES };
