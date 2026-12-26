'use strict';
// Quantities are per serving. Costs are illustrative US grocery estimates,
// and priority is just for planning, never a food safety or expiry date.
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const GROUPS = {
  milk: 'milk|dairy|casein|caseinate|whey|butter|cream|yogurt|cheese|parmesan|mozzarella|feta|ghee|lactalbumin|curds|lactose|buttermilk',
  egg: 'egg|eggs|albumen|albumin|ovalbumin|mayonnaise|mayo|meringue|lysozyme|yolk',
  wheat: 'wheat|bulgur|durum|semolina|spelt|seitan|farro|couscous|pasta|flour|breadcrumbs|bread|noodles|tortilla',
  soy: 'soy|soya|soybean|tofu|tempeh|edamame|miso|tamari|shoyu|lecithin|bean curd',
  peanut: 'peanut|peanuts|groundnut|arachis|goober|satay',
  'tree nut': 'almond|walnut|pecan|cashew|macadamia|pistachio|hazelnut|filbert|pine nut|brazil nut|marzipan|praline|pesto|tree nut',
  sesame: 'sesame|tahini|benne|gingelly|til|sesamum|halva|halvah|gomasio|hummus',
  fish: 'fish|anchovy|anchovies|tuna|salmon|cod|tilapia|bonito|worcestershire',
  shellfish: 'shellfish|crustacean|shrimp|prawn|crab|lobster|krill|crayfish|oyster|clam|mussel|scallop',
  gluten: 'gluten|barley|malt|rye|triticale|oats',
  legume: 'legume|chickpea|garbanzo|bean|lentil|pea|peanut|soy|tofu',
  chickpea: 'chickpea|garbanzo|besan|gram flour|hummus',
  corn: 'corn|maize|polenta',
  mustard: 'mustard|dijon',
};
const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const terms = (s) => String(s || '').split(/[,;\n/]+|\band\b/i).map(norm).filter(Boolean);
const has = (s, word) => !!word && new RegExp('(?:^| )' + word + '(?:es|s)?(?: |$)').test(s);
const synonyms = Object.entries(GROUPS).map(([k,v]) => [k, v.split('|')]);
function hit(name, text) {
  const food = norm(name);
  for (const avoid of terms(text)) {
    if (has(food, avoid) || has(avoid, food)) return avoid;
    for (const [key, names] of synonyms) {
      const asked = (key === 'legume' ? has(avoid,key) : names.some((w) => has(avoid, w))) || (key === 'wheat' && has(avoid, 'gluten')) ||
        (['peanut', 'tree nut'].includes(key) && has(avoid, 'nut'));
      // Recipes use generic packaged products. Without a verified label,
      // exclude common variants containing an allergen too.
      if (asked && (names.some((w) => has(food, w)) ||
          (food === 'bread' && ['milk','soy','egg','sesame','tree nut','peanut'].includes(key)) ||
          (food === 'pasta' && key === 'egg'))) return avoid;
    }
  }
  return '';
}
const AISLES = ['Produce', 'Fridge', 'Cans & jars', 'Grains & bread', 'Pantry'];
const FOOD = {
  spinach: [0, 1, 'cup', .55, 1], tomato: [0, 1, 'whole', .65, 3], mushrooms: [0, 1, 'cup', .75, 2],
  lemon: [0, .25, 'whole', .18, 6], cucumber: [0, .5, 'whole', .5, 3], avocado: [0, .5, 'whole', .8, 1],
  pepper: [0, 1, 'whole', .85, 4], carrot: [0, 1, 'whole', .25, 9], lime: [0, .5, 'whole', .22, 6],
  broccoli: [0, 1, 'cup', .65, 3], potato: [0, 1, 'whole', .4, 10], basil: [0, 4, 'leaf', .22, 1],
  feta: [1, 30, 'g', .63, 4], mozzarella: [1, 50, 'g', .85, 4], yogurt: [1, .25, 'cup', .37, 6],
  chickpeas: [2, .5, 'can', .55], 'black beans': [2,.5,'can',.57], lentils: [2,.5,'can',.6],
  corn: [2,.25,'can',.32], tuna: [2,1,'can',1.3], 'crushed tomatoes': [2,.5,'can',.65],
  rice: [3, .33, 'cup', .17], pasta: [3, 90, 'g', .32], couscous: [3,.5,'cup',.45],
  bread: [3,2,'slice',.35], 'corn tortillas': [3,3,'whole',.5], 'olive oil': [4,1,'tbsp',.18],
  tahini: [4,1,'tbsp',.24], cumin: [4,.5,'tsp',.08], peanuts: [4,2,'tbsp',.22],
  zucchini: [0,.5,'whole',.7,4], onion: [0,.25,'whole',.2,10], 'sweet potato': [0,1,'whole',.9,8],
  tofu: [1,120,'g',1.25,3], peas: [2,.5,'cup',.45], 'white beans': [2,.5,'can',.57],
  quinoa: [3,.33,'cup',.7], paprika: [4,.5,'tsp',.09],
};
// All beans, fish and pulses in these recipes are canned and ready to eat.
const RECIPES = [
  ['Lemon garden bowls', 9, 'bowl', 'spinach,chickpeas,cucumber,lemon,olive oil', 'Rinse the chickpeas and dice cucumber.|Whisk lemon juice with oil and fold everything into the greens.'],
  ['Sunset tacos', 12, 'pan', 'corn tortillas,black beans,corn,avocado,lime,cumin', 'Drain the beans and corn. Warm them with cumin for 5 minutes.|Warm the tortillas one at a time. Fill with beans and finish with avocado and lime.',5],
  ['Caprese toast', 8, 'pan', 'bread,tomato,mozzarella,basil,olive oil', 'Toast the bread in a dry pan for 3 minutes.|Slice tomato and mozzarella, layer on toast and add basil and oil.',3],
  ['Smoky rice skillet', 25, 'pan', 'rice,black beans,pepper,corn,cumin', 'Cook rice with water as directed on the package.|Dice pepper. Simmer with a splash of water, cumin and drained beans and corn for 6 minutes. Fold in rice.',6],
  ['Lemon mushroom pasta', 22, 'pan', 'pasta,mushrooms,spinach,lemon,olive oil', 'Boil pasta according to the package and drain.|Slice mushrooms. Sauté in oil for 6 minutes. Wilt spinach and toss with pasta and lemon.',6],
  ['Crunchy lime salad', 7, 'bowl', 'carrot,cucumber,lime,peanuts,lentils', 'Grate carrot and chop cucumber. Drain lentils.|Toss with lime juice and top with crushed peanuts.'],
  ['Golden potato boats', 15, 'microwave', 'potato,black beans,corn,yogurt', 'Pierce one potato and microwave on a suitable plate for 6 minutes. Check until tender and open carefully.|Heat the drained beans and corn in a microwave-safe bowl. Spoon over potato and top with yogurt.',6],
  ['Herby couscous', 14, 'pan', 'couscous,tomato,feta,basil,lemon', 'Pour boiling water over instant couscous as directed. Cover for 5 minutes.|Fluff, fold in diced tomato and basil and finish with lemon and feta.',5],
  ['Creamy chickpea crunch', 10, 'bowl', 'chickpeas,carrot,spinach,tahini,lemon', 'Drain chickpeas. Slice carrot into ribbons.|Stir tahini and lemon juice with a little water. Toss with chickpeas and vegetables.'],
  ['Tuscan bean pot', 18, 'pan', 'lentils,crushed tomatoes,spinach,basil,olive oil', 'Combine drained lentils and tomatoes. Simmer for 10 minutes.|Wilt spinach in the pot and finish with basil and olive oil.',10],
  ['Tuna cucumber boats', 6, 'bowl', 'cucumber,tuna,lemon,olive oil', 'Halve cucumber and scoop out the seeds.|Drain tuna. Mix with lemon and oil and spoon into the boats.'],
  ['Bright corn cups', 5, 'bowl', 'corn,black beans,lime,tomato', 'Drain corn and beans. Chop tomato.|Toss everything with fresh lime juice.'],
  ['Broccoli rice bowls', 24, 'pan', 'rice,broccoli,carrot,chickpeas,lemon', 'Cook rice in water according to the package.|Steam sliced carrots and broccoli for 6 minutes. Add drained chickpeas, heat through and serve with rice and lemon.',6],
  ['Roasted pepper tray', 35, 'oven', 'pepper,potato,chickpeas,cumin,olive oil', 'Heat the oven to 425°F. Dice potatoes small and slice peppers.|Toss with drained chickpeas, oil and cumin. Roast 25 minutes, turning halfway, until potatoes are tender.',25],
  ['Lentil lime cups', 6, 'bowl', 'lentils,avocado,lime,cucumber', 'Dice avocado and cucumber. Rinse and drain lentils.|Combine and squeeze lime over the top.'],
  ['Tomato basil pasta', 19, 'pan', 'pasta,crushed tomatoes,basil,olive oil', 'Boil pasta following the package and drain.|Simmer tomatoes with oil for 7 minutes. Add torn basil and pasta.',7],
  ['Pepper crunch', 8, 'bowl', 'pepper,carrot,chickpeas,lemon,olive oil', 'Drain chickpeas, chop pepper and grate carrot.|Stir in the chickpeas with olive oil and a squeeze of lemon.'],
  ['Garden soup', 23, 'pan', 'broccoli,potato,carrot,lentils,cumin', 'Dice potato and carrot. Cover with water and simmer for 12 minutes.|Add broccoli florets, cumin and drained lentils. Simmer until tender.',12],
  ['Lemon pea pilaf', 25, 'pan', 'rice,peas,lemon,onion,olive oil', 'Finely dice onion. Soften it in oil for 4 minutes.|Stir in rice and cook with water as directed on the package. Add drained canned peas to warm through. Finish with lemon.',4],
  ['Garden quinoa', 25, 'pan', 'quinoa,tomato,cucumber,lemon,basil', 'Rinse quinoa and cook according to its package.|Dice the tomatoes and cucumber. Fold into the quinoa with lemon juice and torn basil.'],
  ['Smoky tofu bites', 20, 'pan', 'tofu,broccoli,paprika,olive oil,lime', 'Pat firm tofu dry and cube. Break broccoli into small florets.|Toss tofu with paprika. Cook in oil as directed on the packet. Add broccoli with a splash of water. Cover for 5 minutes until tender. Finish with lime.',5],
  ['Sweet potato stacks', 18, 'microwave', 'sweet potato,lentils,tomato,cumin,lemon', 'Pierce the sweet potato and microwave on a suitable plate for 6 minutes. Check and continue until tender.|Drain lentils. Heat with diced tomato and cumin in a microwave-safe bowl. Spoon over potato and squeeze lemon over it.',6],
  ['Two bean chili', 22, 'pan', 'black beans,white beans,crushed tomatoes,cumin,onion', 'Dice onion and soften with a splash of water for 5 minutes.|Add drained beans, tomatoes and cumin. Simmer for 12 minutes, stirring occasionally.',12],
  ['Zucchini ribbons', 15, 'pan', 'zucchini,white beans,olive oil,lemon,pepper', 'Use a peeler to shave zucchini into ribbons. Slice the pepper.|Soften pepper in oil for 5 minutes. Add ribbons and drained beans, warm through and squeeze over lemon.',5],
  ['Baked vegetable couscous', 35, 'oven', 'zucchini,pepper,couscous,olive oil,lemon', 'Heat oven to 425°F. Dice vegetables, toss with oil and roast for 20 minutes.|Prepare instant couscous as the packet directs. Fold in vegetables and lemon.',20],
  ['Tuna bean bowls', 8, 'bowl', 'tuna,white beans,spinach,tomato,lemon', 'Drain tuna and rinse the beans. Dice tomato.|Toss with spinach and lemon juice. Flake tuna over the top.'],
].map(([name, minutes, gear, foods, steps, timer], id) => ({ id, name, minutes, gear, foods: foods.split(','), steps: steps.split('|'), timer }));
const plain = (v, max = 300) => String(v || '').trim().slice(0, max);
const num = (v, min, max, fallback) => Number.isFinite(+v) && +v >= min ? Math.min(max, Math.round(+v)) : fallback;
function card(input = {}) {
  const allergies = String(input.allergies || '').trim();
  if (allergies.length > 450 || (/[^a-z0-9 ,;./()'\-\n]/i.test(allergies)) || (allergies && !terms(allergies).length)) throw Error('Use English ingredient names, separated by commas, for the allergy check.');
  const days = DAYS.filter((d) => input.days?.includes(d));
  if (input.days && !days.length) throw Error('Choose at least one day.');
  return { who: plain(input.who, 100), servings: num(input.servings, 1, 16, 2), allergies, dislikes: plain(input.dislikes), fridge: plain(input.fridge, 600),
    gear: ['bowl','pan','microwave','oven'].filter((g) => g === 'bowl' || (input.gear || ['pan']).includes(g)),
    minutes: num(input.minutes, 5, 120, 30), budget: num(input.budget, 1, 2000, 55), days: days.length ? days : DAYS.slice(0, 5) };
}
const stocked = (c, name) => terms(c.fridge).some((item) => {
  const plain = (s) => s.replace(/^(?:i have |some |the |use first |leftover |\d+ )+/g,'').replace(/oes$/,'o').replace(/s$/,'');
  return plain(item) === plain(name) || item === name || (name === 'tomato' && item === 'tomatoes');
});
// Cards are immutable snapshots. Reuse one check per ingredient per card,
// including when calculating alternative plates for the whole week.
const checked = new WeakMap();
function status(c,food) {
  let cache = checked.get(c);
  if (!cache) checked.set(c,cache = new Map());
  if (!cache.has(food)) cache.set(food,{stock:stocked(c,food),allergy:hit(food,c.allergies),dislike:hit(food,c.dislikes)});
  return cache.get(food);
}
const inFridge = (c,k) => status(c,k).stock;
const price = (foods, c) => foods.reduce((sum,k) => sum + (inFridge(c, k) ? 0 : FOOD[k][3] * c.servings), 0);
function ingredients(foods, c) {
  const map = new Map();
  for (const name of foods) {
    const [aisle, amount, unit] = FOOD[name];
    const n = (map.get(name)?.amount || 0) + amount * c.servings;
    const units = n === 1 || ['g','tsp','tbsp','whole'].includes(unit) ? unit : unit === 'leaf' ? 'leaves' : unit + 's';
    map.set(name, { name, amount: n, aisle: AISLES[aisle], have: inFridge(c,name), quantity: Number(n.toFixed(2)) + ' ' + units });
  }
  return [...map.values()].sort((a,b) => AISLES.indexOf(a.aisle) - AISLES.indexOf(b.aisle) || a.name.localeCompare(b.name));
}
const conflict = (r,c) => r.foods.filter((food) => status(c,food).allergy);
const available = (r,c,day) => c.gear.includes(r.gear) && (DAYS.indexOf(day) >= 5 || r.minutes <= c.minutes) && !r.foods.some((k) => status(c,k).dislike);
function plan(old, input, change) {
  const c = card(input), likes = old.likes || [], ids = {}, excluded = new Set();
  const menu = c.days.map((d) => RECIPES[old.ids?.[d]]).filter(Boolean);
  const used = new Set(change ? menu.map((r) => r.id) : []);
  const shared = new Set(), consumed = new Set();
  let remaining = c.budget;
  if (change && !c.days.includes(change.day)) throw Error('Choose a day on the plan.');
  if (change) for (const day of c.days) if (day !== change.day) {
    const r = RECIPES[old.ids[day]];
    remaining -= price(r.foods,c);
    for (const food of r.foods) {shared.add(food); consumed.add(food);}
  }
  let lastGear;
  for (const day of c.days) {
    if (change && change.day !== day) {
      ids[day] = old.ids[day];
      continue;
    }
    const prev = RECIPES[old.ids?.[day]];
    const pool = RECIPES.filter((r) => {
      if (!available(r,c,day)) return false;
      const blocked = conflict(r,c);
      if (blocked.length) { for (const k of blocked) excluded.add(k); return false; }
      if (change?.pick !== undefined) return r.id === change.pick;
      return !change || r.id !== prev.id && (!change.fast || r.minutes < prev.minutes);
    });
    const score = (r) => {
      const cost = price(r.foods,c);
      const stock = r.foods.reduce((n,k) => n + (shared.has(k) ? 2 : 0) + (inFridge(c,k) ? consumed.has(k) ? 1 : 5 + 20 / (FOOD[k][4] || 30) : 0), 0);
      return stock + (likes.includes(r.id) ? 4 : 0) - (used.has(r.id) ? 45 : 0) - cost * .35 - (lastGear === r.gear ? 4 : 0) -
        Math.max(0, cost - remaining / (change ? 1 : c.days.length - Object.keys(ids).length)) * 6 - (change?.fast ? r.minutes * 4 : 0);
    };
    const best = pool.sort((a,b) => score(b) - score(a) || a.id - b.id)[0];
    if (!best) throw Error(change?.fast ? 'No faster match. Try Swap or change your time and equipment.' : 'No match. Try more time or equipment. Keep your allergy restrictions in place.');
    ids[day] = best.id;
    lastGear = best.gear;
    used.add(best.id);
    for (const k of best.foods) { shared.add(k); consumed.add(k); }
    remaining -= price(best.foods,c);
  }
  const blocked = [...new Set([...terms(c.fridge).filter((f) => hit(f,c.allergies)), ...menu.flatMap((r) => r.foods.filter((k) => hit(k,c.allergies)))])];
  const next = { card: c, ids, likes, excluded: [...excluded], checked: [], blocked };
  const before = new Map(old.card ? view(old).list.map((r) => [r.name,r.amount]) : []);
  next.checked = view(next).list.filter((r) => old.checked?.includes(r.name) && before.get(r.name) === r.amount).map((r) => r.name);
  return next;
}
function view(state = {}) {
  const c = state.card || card(), plates = [], alerts = new Set(state.blocked);
  for (const day of c.days) {
    const r = RECIPES[state.ids?.[day]];
    if (!r) continue;
    const blocked = conflict(r,c);
    if (blocked.length) { for (const k of blocked) alerts.add(k); continue; }
    const choices = RECIPES.filter((x) => x !== r && available(x,c,day) && !conflict(x,c).length)
      .map(({id,name,minutes,foods}) => ({id,name,minutes,cost:price(foods,c)})).sort((a,b) => a.minutes-b.minutes);
    plates.push({ ...r, day, choices, liked: state.likes?.includes(r.id), items: ingredients(r.foods,c), cost: price(r.foods,c) });
  }
  const foods = plates.flatMap((r) => r.foods);
  const list = ingredients(foods,c).filter((r) => !r.have).map((r) => ({ ...r, done: !!state.checked?.includes(r.name) }));
  return { card: c, plates, list, total: price(foods,c), alerts: [...alerts], excluded: state.excluded || [] };
}
function shopping(v) {
  return AISLES.map((a) => [a, ...v.list.filter((i) => i.aisle === a && !i.done).map((i) => i.name + ' · ' + i.quantity)])
    .filter((xs) => xs.length > 1).map((xs) => xs.join('\n')).join('\n\n');
}
module.exports = { DAYS, RECIPES, card, plan, view, shopping, hit };
