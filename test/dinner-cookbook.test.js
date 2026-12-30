'use strict';
// The cookbook itself, and the check that keeps out what somebody must not eat: every recipe, every food, every allergy.
// Then what one buys and measures, the week without the same thing twice running, and recipes of the user's own.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { FOOD, RECIPES, AISLES } = require('../src/main/daily/recipes');
const { hit, unknown, USUAL } = require('../src/main/daily/allergens');
const { DAYS, KITCHENS, plan, view, shopping, kind, measure, packs } = require('../src/main/daily/dinner');
const reader = require('../src/main/daily/recipe-reader');
const { kitchen } = require('./dinner-fixture');

// Written down by hand and not taken from the check: what each food of the cookbook has in it, or often has as a bought product.
const HOLDS = {
  Milk: 'milk, butter, heavy cream, sour cream, yogurt, cheddar, mozzarella, parmesan, feta, paneer, bread, burger buns, naan, pita, panko, flour tortillas, gnocchi, Italian sausage, vegetable broth, chicken broth',
  Eggs: 'eggs, mayonnaise, pasta, egg noodles, gnocchi, bread, burger buns, naan, pita, panko, Italian sausage',
  Wheat: 'pasta, egg noodles, gnocchi, couscous, bread, burger buns, flour tortillas, corn tortillas, naan, pita, panko, flour, soy sauce, Italian sausage, vegetable broth, chicken broth',
  Gluten: 'pasta, egg noodles, gnocchi, couscous, bread, burger buns, flour tortillas, corn tortillas, naan, pita, panko, flour, soy sauce, Italian sausage, vegetable broth, chicken broth',
  Soy: 'tofu, soy sauce, mayonnaise, bread, burger buns, naan, pita, panko, flour tortillas, gnocchi, Italian sausage, vegetable broth, chicken broth',
  Peanuts: 'peanuts, peanut butter, bread, burger buns, naan, pita',
  'Tree nuts': 'cashews, coconut milk, bread, burger buns, naan, pita',
  Sesame: 'tahini, sesame oil, sesame seeds, bread, burger buns, naan, pita, panko',
  Fish: 'salmon, cod, tilapia, tuna, red curry paste',
  Shellfish: 'shrimp, red curry paste',
};

test('every recipe is whole: real steps, amounts for all foods, nothing named that is not on the list', () => {
  assert.ok(RECIPES.length >= 90, String(RECIPES.length));
  assert.equal(new Set(RECIPES.map((r) => r.name)).size, RECIPES.length);
  const NAMED = { eggs: /\beggs?\b(?! noodles)/, rice: /\brice\b(?! noodles| vinegar)/, corn: /\bcorn\b(?! tortilla)/, onion: /(?<!green )\bonions?\b/, milk: /(?<!coconut )\bmilk\b/, tomato: /(?<!crushed |cherry |the |and |, )\btomato(?:es)?\b(?! paste)/,
    flour: /\bflour\b(?! tortilla)/, potato: /(?<!sweet )\bpotato(?:es)?\b(?! masher)/, butter: /(?<!peanut )\bbutter(?:ed)?\b/, pasta: /\bpasta\b/, peas: /\bpeas\b/, honey: /\bhoney\b/, basil: /\bbasil\b/, cheddar: /\bcheddar\b/, parmesan: /\bparmesan\b/,
    lemon: /\blemon\b/, lime: /\blime\b/, spinach: /\bspinach\b/, garlic: /\bgarlic\b/, ginger: /\bginger\b/, cumin: /\bcumin\b/, 'soy sauce': /\bsoy sauce\b/, 'olive oil': /\bolive oil\b/, 'canola oil': /\bcanola oil\b/, cucumber: /\bcucumber\b/, avocado: /\bavocado\b/, yogurt: /\byogurt\b/ };
  const HEAT = { chicken: '165°F', 'ground turkey': '165°F', beef: null, fish: null };
  for (const r of RECIPES) {
    assert.ok(r.steps.length >= 6 && r.steps.length <= 8, `${r.name}: ${r.steps.length} steps`);
    assert.ok(r.minutes >= 5 && r.minutes <= 60 && KITCHENS.includes(r.from) && ['bowl', 'pan', 'microwave', 'oven'].includes(r.gear), r.name);
    const text = r.steps.join('\n').toLowerCase();
    for (const x of r.items) {
      assert.ok(FOOD[x.name], `${r.name}: ${x.name}`);
      assert.ok(x.amount > 0 && x.amount <= 8, `${r.name}: ${x.amount} ${x.name}`);
      const word = x.name.toLowerCase().split(' ').at(-1).replace(/(?:es|s)$/, '');
      const meat = AISLES.indexOf(FOOD[x.name].aisle) === 1 && x.name.split(' ')[0].toLowerCase();
      assert.ok(text.includes(word) || (meat && text.includes(meat)), `${r.name} never says what to do with the ${x.name}`);
    }
    for (const [food, re] of Object.entries(NAMED)) if (re.test(text)) assert.ok(r.foods.includes(food), `${r.name} uses ${food} that is not on its list`);
    for (const step of r.steps) assert.match(step, /^[A-Z].+[.!]$/, r.name);
    if (r.timer) assert.match(text, new RegExp(`\\b${r.timer}(?: more)? minutes|\\b${r.timer / 2} minutes a side`), `${r.name}: ${r.timer} minutes`);
    if (r.gear !== 'bowl') assert.match(text, /\bminutes?\b|\bseconds\b/, r.name);
    if (r.gear === 'bowl') assert.doesNotMatch(text, /skillet|saucepan|oven|simmer|boil/, r.name);
    if (r.gear !== 'oven') assert.doesNotMatch(text, /heat the oven/, r.name);
    if (HEAT[r.main]) assert.ok(text.includes(HEAT[r.main].toLowerCase()), `${r.name} says no safe temperature`);
    if (/ground beef|ground pork|italian sausage/i.test(r.foods.join())) assert.match(text, /160°f/, r.name);
    if (/pork (?:chops|tenderloin)|salmon|cod|tilapia/.test(r.foods.join())) assert.match(text, /145°f/, r.name);
  }
  for (const gear of ['bowl', 'pan', 'microwave', 'oven']) assert.ok(RECIPES.some((r) => r.gear === gear));
  for (const k of KITCHENS) assert.ok(RECIPES.filter((r) => r.from === k).length >= 8, k);
  const mains = RECIPES.map((r) => r.main);
  for (const [main, least] of [['chicken', 10], ['beef', 8], ['pork', 7], ['fish', 7], ['shrimp', 3], ['eggs', 6]]) assert.ok(mains.filter((m) => m === main).length >= least, main);
  assert.ok(RECIPES.filter((r) => kind(r) === 'vegan').length >= 20 && RECIPES.filter((r) => kind(r) === 'vegetarian').length >= 20);
  assert.ok(RECIPES.filter((r) => r.minutes <= 20).length >= 25);
  assert.deepEqual(Object.keys(FOOD).filter((f) => !RECIPES.some((r) => r.foods.includes(f))), []);
});

test('the allergy check goes through every food and every recipe, and no plan has a dish with it', () => {
  assert.deepEqual(Object.keys(HOLDS), USUAL);
  for (const allergy of USUAL) {
    const holds = new Set(HOLDS[allergy].split(', '));
    for (const food of holds) assert.ok(FOOD[food], food);
    for (const food of Object.keys(FOOD)) assert.equal(!!hit(food, allergy), holds.has(food), `${allergy}: ${food}`);
    const bad = new Set(RECIPES.filter((r) => r.foods.some((f) => holds.has(f))).map((r) => r.id));
    assert.ok(bad.size && bad.size < RECIPES.length - 12, `${allergy} leaves ${RECIPES.length - bad.size}`);
    const v = view(plan({}, { allergies: allergy, days: DAYS, minutes: 120, gear: ['pan', 'microwave', 'oven'] }));
    assert.equal(v.plates.length, 7, allergy);
    for (const p of v.plates) for (const id of [p.id, ...p.choices.map((x) => x.id)]) assert.ok(!bad.has(id), `${allergy}: ${RECIPES[id].name}`);
    // None is kept out for no reason either.
    assert.equal(new Set([v.plates[0].id, ...v.plates[0].choices.map((x) => x.id)]).size, RECIPES.length - bad.size, allergy);
  }
  const all = view(plan({}, { allergies: USUAL.join(', '), days: DAYS, minutes: 60, gear: ['pan', 'microwave', 'oven'] }));
  for (const p of all.plates) for (const f of p.foods) for (const allergy of USUAL) assert.ok(!HOLDS[allergy].split(', ').includes(f), `${p.name}: ${f}`);
  assert.equal(new Set(all.plates.map((p) => p.id)).size, 7);
});

test('what sounds alike is told apart, and a word that is not known is said to be unknown', () => {
  for (const [food, avoid] of [['2 large eggs, beaten', 'no eggs'], ['1 cup half-and-half', 'dairy free'], ['Penne', 'celiac'], ['1 tbsp worcestershire sauce', 'fish'], ['1 lb jumbo prawns', 'seafood'], ['chocolate chips', 'tree nuts'], ['pancetta', 'pork'], ['jambon and ham', 'vegetarian'], ['honey', 'vegan'], ['hoisin', 'peanut allergy'], ['curry powder', 'mustard'], ['gluten-free oats', 'gluten']]) assert.ok(hit(food, avoid), `${food} / ${avoid}`);
  for (const [food, avoid] of [['coconut milk', 'milk'], ['peanut butter', 'dairy'], ['rice noodles', 'wheat'], ['eggplant', 'eggs'], ['butternut squash', 'nuts'], ['nutmeg', 'nuts'], ['oyster mushrooms', 'shellfish'], ['water chestnuts', 'tree nuts'], ['lentils', 'peanuts'], ['grapes', 'peas'], ['cornstarch', 'wheat']]) assert.equal(hit(food, avoid), '', `${food} / ${avoid}`);
  assert.equal(hit('salmon', 'tuna', { loose: true }), ''); // a dislike is no allergy
  assert.ok(hit('salmon', 'tuna'));
  assert.deepEqual(unknown('milk, penuts, sulfites, mushrooms', ['mushrooms']), ['penuts', 'sulfites']);
  assert.deepEqual(view(plan({}, { allergies: 'penuts' })).unknown, ['penuts']);
});

test('"gluten free" takes away the wheat and never another thing that somebody is allergic to', () => {
  for (const [food, avoid] of [['gluten free peanut butter', 'peanuts'], ['2 tbsp gluten-free peanut butter', 'nuts'], ['gluten free almond flour', 'tree nuts'], ['gluten free walnut pasta', 'tree nuts'], ['gluten free cheese crackers', 'milk'],
    ['gluten free shrimp', 'shellfish'], ['gluten free fish sticks', 'fish'], ['gluten free peanut butter cookies', 'peanuts'], ['gluten free bread', 'eggs'], ['gluten free soy sauce', 'soy'], ['gluten free chicken broth', 'chicken'], ['gluten free mustard', 'mustard'],
    ['gluten free tahini noodles', 'sesame'], ['gluten free rolled oats', 'celiac'], ['oat milk', 'celiac'], ['oat milk', 'gluten'], ['1 cup rolled oat', 'gluten'], ['gluten free flour, then couscous', 'celiac'], ['gluten free bread and beer', 'gluten'],
    ['gluten free flour, wheat bran', 'wheat'], ['pasta (not gluten free)', 'celiac'], ['non-gluten-free flour', 'gluten'], ['gluten free barley soup', 'celiac'], ['gluten free oatmeal cookies', 'celiac']]) assert.ok(hit(food, avoid), `${food} / ${avoid}`);
  for (const [food, avoid] of [['gluten free bread', 'celiac'], ['2 slices gluten-free sandwich bread', 'gluten'], ['gluten free pasta', 'wheat'], ['gluten free all-purpose flour', 'celiac'], ['gluten free flour tortillas', 'celiac'], ['gluten free peanut butter', 'celiac'],
    ['gluten free peanut butter', 'milk'], ['gluten free soy sauce', 'celiac'], ['gluten free tamari', 'gluten'], ['gluten free almond flour', 'wheat'], ['gluten free peanut butter cookies', 'gluten'], ['gluten free chicken broth', 'celiac'], ['tofu, gluten free', 'celiac'],
    ['gluten free pizza dough', 'celiac'], ['gluten free rice noodles', 'eggs'], ['buckwheat', 'celiac'], ['buckwheat flour', 'wheat'], ['oat milk', 'milk']]) assert.equal(hit(food, avoid), '', `${food} / ${avoid}`);
  const own = [{ id: 1000, name: 'Morning smoothie', minutes: 5, servings: 1, gear: 'bowl', steps: ['Blend it.'], items: [{ name: 'gluten free peanut butter', text: '2 tbsp gluten free peanut butter', amount: 2, unit: 'tbsp' }, { name: 'banana', text: '1 banana', amount: 1, unit: '' }] }];
  const v = view(plan({ likes: [1000] }, { allergies: 'peanuts', days: DAYS }, undefined, { own }), own);
  assert.equal(v.plates.length, 7);
  for (const p of v.plates) assert.ok(p.id !== 1000 && !p.choices.some((x) => x.id === 1000));
});

test('an allergy in the plural keeps out the food in the singular, and the other way round', () => {
  const left = (allergy) => RECIPES.filter((r) => !r.foods.some((f) => hit(f, allergy)));
  for (const [many, one] of [['onions', 'onion'], ['peppers', 'bell pepper'], ['potatoes', 'potato'], ['tomatoes', 'tomato'], ['carrots', 'carrot'], ['avocados', 'avocado'], ['Raw onions', 'onion'], ['no onions of any kind, bell peppers', 'bell pepper'], ['tomato products', 'tomato']]) {
    for (const r of left(many)) assert.ok(!r.foods.some((f) => f.split(' ').some((w, i, all) => all.slice(i).join(' ') === one)), `${many}: ${r.name}`);
    assert.ok(left(many).length > 40, `${many}: ${left(many).length}`);
  }
  for (const [food, avoid] of [['1 cup cherry jam', 'cherries'], ['dried cherries', 'cherry'], ['Danish pastry', 'pastries'], ['pastries', 'pastry'], ['1 diced red onion', 'onions'], ['chili flakes', 'chilies'], ['salsa', 'chillies'], ['1 peach', 'peaches'], ['1 bay leaf', 'bay leaves'], ['olive tapenade', 'olives'],
    ['tomato', 'cherries or tomatoes'], ['red pepper', 'peppers'], ['onion and pepper', 'peppers']]) assert.ok(hit(food, avoid), `${food} / ${avoid}`);
  assert.ok(hit('olive oil', 'olives'));
  assert.equal(hit('olive oil', 'olives', { loose: true }), '');
  assert.ok(hit('cherry tomatoes', 'cherry tomatoes'));
  for (const [food, avoid] of [['cherry tomatoes', 'cherries'], ['salt and pepper', 'peppers'], ['black pepper', 'peppers'], ['green onion', 'greens'], ['cherry tomatoes', 'berries'], ['asparagus', 'peas'], ['rice', 'spices'], ['couscous salad', 'cabbages']]) assert.equal(hit(food, avoid), '', `${food} / ${avoid}`);
});

test('dishes and products that are made of an allergen count as it, and a comma parts two foods', () => {
  const MADE = { milk: 'chevre, labneh, skyr, quark, stilton, emmental, beurre blanc, pesto, roux', eggs: 'macarons, amaretti, bearnaise', 'tree nuts': 'pignoli, gianduja, romesco, macaron, amaretti, pine nuts, brazil nuts, nut butter, chopped nuts', peanuts: 'chopped nuts, mixed nuts, 2 tbsp nut butter, pad thai',
    sesame: 'gomashio, tahini', fish: 'dashi, katsuobushi, nam pla, nuoc mam, monkfish, whitefish, XO sauce', shellfish: 'cuttlefish, XO sauce', soy: 'natto, yuba, okara, TVP, textured vegetable protein',
    celiac: 'phyllo, sourdough, focaccia, rigatoni, fusilli, wonton wrappers, kamut, einkorn, emmer, freekeh, roux, pancake mix' };
  for (const [avoid, foods] of Object.entries(MADE)) for (const food of foods.split(', ')) assert.ok(hit(food, avoid), `${food} / ${avoid}`);
  for (const line of ['Stir in the rice, milk and sugar.', 'Add coconut; butter; salt', '1 cup rice (milk to taste)']) assert.ok(hit(line, 'milk'), line);
  for (const [food, avoid] of [['pine nuts', 'peanuts'], ['brazil nuts', 'peanuts'], ['chestnut mushrooms', 'tree nuts'], ['oyster mushroom', 'shellfish'], ['1 water chestnut, sliced', 'nuts'], ['rice milk', 'milk'], ['coconut cream', 'dairy'], ['edamame', 'milk'], ['sushi rice', 'fish'], ['rice vermicelli', 'celiac']]) assert.equal(hit(food, avoid), '', `${food} / ${avoid}`);
  assert.ok(hit('vegetable oil', 'soy'));
  for (const avoid of ['nuts of any kind', 'all kinds of nuts', 'mixed nuts', 'no nuts']) for (const food of ['peanuts', 'cashews']) assert.ok(hit(food, avoid), `${food} / ${avoid}`);
  assert.equal(hit('peanuts', 'pine nuts'), '');
});

test('no two evenings in a row are built on the same thing, and a new week is a new one', () => {
  let s = {}, seen = new Set();
  for (const input of [{ days: DAYS }, { days: DAYS, budget: 40 }, { days: DAYS, diet: 'vegan' }, { days: DAYS, diet: 'vegetarian', tastes: ['Italian'] }, { days: DAYS, fridge: 'chicken, rice, beans, tofu' }, { days: DAYS, servings: 6, budget: 300, gear: ['pan', 'oven'] }]) {
    s = plan(s, input);
    for (let week = 0; week < 6; week++) {
      const { plates } = view(s);
      for (let i = 1; i < plates.length; i++) assert.notEqual(plates[i].main, plates[i - 1].main, `${plates[i - 1].name}, then ${plates[i].name}`);
      for (const p of plates) if (input.diet === 'vegan') assert.equal(p.kind, 'vegan');
      if (week) for (const p of plates) assert.ok(input.diet || input.fridge || !seen.has(p.id), `${p.name} comes back`);
      seen = new Set(plates.map((p) => p.id));
      s = plan(s, s.card, { day: 'Wednesday' });
      const swapped = view(s).plates;
      assert.ok(swapped[2].main !== swapped[1].main && swapped[2].main !== swapped[3].main);
      seen.add(swapped[2].id);
      s = plan(s, s.card, undefined, { fresh: true });
    }
  }
  const italian = view(plan({}, { tastes: ['Italian'], days: DAYS, minutes: 60, gear: ['pan', 'oven'] })).plates.filter((p) => p.from === 'Italian').length;
  assert.ok(italian >= 3, String(italian));
});

test('the shop sells whole things, and the pan takes quarters and thirds', () => {
  assert.equal(packs('lemon', 0.25).text, '1');
  assert.equal(packs('black beans', 1.5).text, '2 cans');
  assert.equal(packs('chicken breast', 0.8).text, '1 lb');
  assert.equal(packs('ground beef', 1.26).text, '1½ lb');
  assert.equal(packs('spinach', 6).text, '2 bags, 5 oz each');
  assert.equal(packs('burger buns', 9).text, '2 packs of 8');
  assert.equal(measure(0.66, 'cup'), '⅔ cup');
  assert.equal(measure(1.5, 'can'), '1½ cans');
  assert.equal(measure(3, 'tsp'), '1 tbsp');
  assert.equal(measure(8, 'tbsp'), '½ cup');
  assert.equal(measure(0.5, '', 'eggs'), '1');
  assert.equal(measure(0.125, 'tsp'), 'a pinch');
  const v = view(plan({}, { servings: 3, days: DAYS }));
  for (const x of v.list) assert.match(x.quantity, /^(?:\d+(?: \w|$)|\d*[¼½¾]? ?\d* lb$)/, `${x.name}: ${x.quantity}`);
  for (const p of v.plates) for (const x of p.items) assert.match(x.quantity, /^(?:\d+|\d*[¼⅓½⅔¾])(?: [a-z]+)?$|^a pinch$/, `${x.name}: ${x.quantity}`);
  assert.doesNotMatch(shopping(v), /\d\.\d|\bpinch|[⅓⅔]/);
  assert.equal(Math.round(v.total * 100), Math.round(v.list.reduce((n, x) => n + x.cost, 0) * 100));
  const said = v.plates.flatMap((p) => p.items.map((x) => x.said)).join('\n');
  assert.doesNotMatch(said, /\b1 eggs|\b[2-9] (?:lemon|tomato|onion)$|undefined|NaN/m);
});

const PAGE = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"A kitchen"},
{"@type":["Recipe","NewsArticle"],"name":"Grandma&#39;s Satay Noodles","recipeYield":["4","4 servings"],"totalTime":"PT1H5M","recipeIngredient":["12 oz udon","1/2 cup crunchy peanut butter","2 tbsp soy sauce","1 1/2 cups <b>shredded</b> cabbage","2 large eggs"],
"recipeInstructions":[{"@type":"HowToSection","name":"Sauce","itemListElement":[{"@type":"HowToStep","text":"Whisk the peanut butter with the soy sauce."}]},{"@type":"HowToStep","text":"<p>Boil the udon in a pot.</p>"},{"@type":"HowToStep","text":"Toss &amp; serve."}]}]}</script></head><body></body></html>`;

test('a recipe of their own comes out of a page, a photo or their own words', () => {
  const a = reader.fromPage(PAGE, 'https://www.kitchen.example/noodles');
  assert.deepEqual({ ...a, items: a.items.length }, { name: "Grandma's Satay Noodles", servings: 4, minutes: 65, items: 5, steps: ['Whisk the peanut butter with the soy sauce.', 'Boil the udon in a pot.', 'Toss & serve.'], from: 'kitchen.example' });
  assert.equal(reader.fromPage('<script type="application/ld+json">{"@type":"Article"}</script>'), null);
  assert.equal(reader.fromPage('<script type="application/ld+json">{oops</script>'), null);
  const one = reader.fromPage(`<script type='application/ld+json'>[{"@type":"Recipe","name":"Soup","prepTime":"PT10M","cookTime":"PT20M","recipeYield":"Serves 2","recipeIngredient":"1 onion","recipeInstructions":"1. Chop the onion.\\n2. Boil it."}]</script>`);
  assert.deepEqual(one, { name: 'Soup', servings: 2, minutes: 30, items: ['1 onion'], steps: ['Chop the onion.', 'Boil it.'], from: '' });

  // As a text recognition gives it back: no bullets, long lines broken in two.
  const photo = reader.fromText('SUNDAY LENTIL SOUP\nServes 6   Total time: 1 hr 10 min\nINGREDIENTS\n2 tablespoons olive oil\n1 large onion, diced\n1 1/2 cups dried red lentils, picked over and\nrinsed well\n6 cups water\nDIRECTIONS\n1 Heat the oil in a large pot and soften the\nonion for 8 minutes.\n2 Add the lentils and water.\n3 Simmer until soft, 40 minutes.\nNOTES\nFreezes well.');
  assert.deepEqual([photo.name, photo.servings, photo.minutes, photo.items.length, photo.steps.length], ['SUNDAY LENTIL SOUP', 6, 70, 4, 3]);
  assert.match(photo.items[2], /rinsed well$/);
  assert.match(photo.steps[0], /^Heat the oil .* 8 minutes\.$/);
  const typed = reader.fromText('Eggs on toast\n2 eggs\n1 slice bread\nToast the bread.\nFry the eggs in a pan.');
  assert.deepEqual([typed.name, typed.items, typed.steps.length], ['Eggs on toast', ['2 eggs', '1 slice bread'], 2]);

  for (const [line, name, amount, unit] of [['1 1/2 cups long-grain rice, rinsed', 'rice', 1.5, 'cup'], ['1 (15 oz) can black beans, drained', 'black beans', 1, 'can'], ['½ teaspoon ground cumin', 'cumin', 0.5, 'tsp'], ['2-3 tbsp olive oil', 'olive oil', 3, 'tbsp'], ['2 sticks unsalted butter', 'butter', 16, 'tbsp'], ['3 cloves garlic', 'garlic', 3, 'clove'], ['2 scallions', 'green onion', 2, ''], ['1 cup almond flour', 'almond flour', 1, 'cup'], ['salt to taste', 'salt', null, '']]) {
    const x = reader.item(line);
    assert.deepEqual([x.name, x.amount, x.unit], [name, amount, unit], line);
  }
  assert.throws(() => reader.complete({ name: 'x', items: [], steps: ['Eat.'] }), /ingredient/);
  assert.throws(() => reader.complete({ name: '', items: ['1 egg'], steps: ['Eat.'] }), /name/);
});

test('their own recipes go through the same allergy check, into the week and onto the list, and can be deleted', async (t) => {
  const { ask, part, id } = kitchen(t);
  assert.ok(id);
  const find = await ask('find', { from: 'text', text: 'Eggs on toast\nServes 2\nIngredients\n4 eggs\n2 slices sourdough bread\n1 pinch smoked salt\nSteps\nToast the bread.\nFry the eggs in a pan until set.' });
  let s = ask('keep', { ...find, minutes: 10 });
  assert.equal(s.kept, 1000);
  assert.deepEqual(part.recipes().map((r) => r.name), ['Eggs on toast']);
  s = ask('plan', { days: ['Monday', 'Tuesday'], servings: 3 });
  assert.ok(s.plates[0].choices.some((x) => x.id === 1000) || s.plates[0].id === 1000);
  if (s.plates[0].id !== 1000) s = ask('replace', { day: 'Monday', pick: 1000 });
  const p = s.plates[0];
  assert.deepEqual(p.items.map((x) => x.said), ['6 eggs', '3 slices bread', '2 pinches smoked salt']);
  assert.equal(s.list.find((x) => x.name === 'eggs').quantity, '1 dozen');
  assert.equal(s.list.find((x) => x.name === 'smoked salt').cost, null);
  assert.ok(s.unpriced >= 1);
  // Sesame hides in bought bread, and "sourdough bread" is their own word for it.
  s = ask('plan', { days: ['Monday'], allergies: 'sesame' });
  assert.equal(s.pending, true);
  assert.deepEqual(s.own[0].against, ['sesame']);
  assert.ok(s.plates[0].id !== 1000 && s.plates[0].choices.every((x) => x.id !== 1000));
  // A word in a step counts as much as one in the list.
  s = ask('keep', { name: 'Plain rice', items: ['1 cup rice'], steps: ['Boil the rice.', 'Serve with satay.'], servings: 2, minutes: 20 });
  s = ask('plan', { days: ['Monday'], allergies: 'peanuts' });
  assert.deepEqual(s.own.map((r) => r.against), [['peanuts'], ['peanuts']]);
  ask('discard');
  s = ask('forget', { id: 1000 });
  assert.deepEqual(s.own.map((r) => r.id), [1001]);
  assert.ok(s.plates.length === 2 && s.plates.every((x) => x.id !== 1000), 'the evening has another dish');
  assert.deepEqual(ask('back').own.map((r) => r.id), [1000, 1001]);
  ask('forget', { id: 1001 });
  assert.equal(ask('keep', { name: 'New', items: ['1 egg'], steps: ['Boil it in a pot.'] }).kept, 1002);
  assert.deepEqual(ask('clear').own.length, 2, 'deleting the plan leaves the recipes');
  assert.deepEqual(ask('clear', { recipes: true }).own, []);
  assert.deepEqual(part.recipes(), []);
});

test('the question about this week shows it as it stands, with their swaps', async (t) => {
  const { ask, talk } = kitchen(t);
  let s = ask('plan', {});
  s = ask('replace', { day: 'Tuesday', pick: s.plates[1].choices.at(-1).id });
  const was = s.plates.map((p) => p.id);
  await talk.daily.dinner.match('What are we eating this week?').run();
  assert.deepEqual(ask('view').plates.map((p) => p.id), was);
  await talk.daily.dinner.match('Plan a new week of dinners').run();
  assert.ok(ask('view').plates.every((p) => !was.includes(p.id)));
});

test('the recipe in the open browser is read from the page itself, never from a private window', async (t) => {
  const seen = [], w = { id: 5, title: 'Satay noodles - Google Chrome', exe: 'chrome' };
  let hidden = false, text = '';
  const { ask } = kitchen(t, { ctx: { input: { listWindows: () => [{ id: 1, title: 'Bob', exe: 'bob' }, w], windowInfo: () => ({ y: 0, scale: 1 }) }, uia: { address: async () => ({ address: 'www.kitchen.example/noodles', hidden }), text: async () => text } },
    fetchPage: async (url) => { seen.push(url); return url.endsWith('robots.txt') ? { status: 200, text: seen.robots || '' } : { status: 200, text: PAGE }; } });
  assert.equal((await ask('find', { from: 'page' })).name, "Grandma's Satay Noodles");
  assert.deepEqual(seen, ['https://www.kitchen.example/robots.txt', 'https://www.kitchen.example/noodles']);
  // Where the site wants no visits of programs, only what already stands in the window is read.
  seen.length = 0;
  seen.robots = 'User-agent: *\nDisallow: /';
  text = 'Menu\nSearch\nIngredients\n1 onion\nDirections\nBoil the onion in a pot.\nComments (12)\nLovely!';
  const got = await ask('find', { from: 'page' });
  assert.deepEqual([got.name, got.items, got.steps, got.from], ['Satay noodles', ['1 onion'], ['Boil the onion in a pot.'], 'kitchen.example']);
  assert.equal(seen.length, 1);
  text = 'Nothing to cook here';
  await assert.rejects(ask('find', { from: 'page' }), /paste/);
  hidden = true;
  await assert.rejects(ask('find', { from: 'page' }), /no recipe in your browser/);
  w.title = 'Satay - InPrivate - Microsoft Edge';
  hidden = false;
  await assert.rejects(ask('find', { from: 'page' }), /no recipe in your browser/);
});

test('a photo is read by Windows on this PC', async (t) => {
  const line = (s) => s.split(' ').map((text) => ({ text }));
  const { ask } = kitchen(t, { ctx: { agent: { reader: { read: async ({ data }) => { assert.ok(Buffer.isBuffer(data)); return { lines: ['Bean soup', 'Ingredients', '1 can white beans', 'Method', 'Warm the beans in a pot.'].map(line) }; } } } } });
  assert.deepEqual((await ask('find', { from: 'photo', bytes: new Uint8Array([1, 2]) })).items, ['1 can white beans']);
  await assert.rejects(ask('find', { from: 'photo', bytes: 'x' }), /picture/);
});

test('the example week opens whole, is not kept, and nothing of theirs is lost by looking at it', async (t) => {
  const { ask, writes, sent } = kitchen(t);
  const first = await ask('example');
  assert.equal(first.example, true);
  assert.equal(first.plates.length, 5);
  assert.ok(first.list.length > 10 && first.plates.every((p) => p.steps.length > 1 && p.cost > 0));
  assert.deepEqual([writes.length, sent.length], [0, 0]);
  const back = await ask('discard');
  assert.deepEqual([back.example, back.plates.length], [false, 0]);
  await ask('plan', { servings: 2, days: DAYS.slice(0, 3), gear: ['pan'], minutes: 30, budget: 60, allergies: 'milk' });
  assert.equal((await ask('example')).example, false, 'nor does it take the place of a week that waits for a look');
  const mine = await ask('accept'), kept = writes.length;
  assert.deepEqual([mine.example, mine.plates.length], [false, 3]);
  const again = await ask('example'); // whoever has a week of their own keeps seeing that one
  assert.deepEqual([again.example, again.plates.map((p) => p.name), writes.length], [false, mine.plates.map((p) => p.name), kept]);
});
