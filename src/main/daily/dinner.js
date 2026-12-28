'use strict';
// Plans the dinners of a week on this PC, without the model: from the cookbook and the user's own recipes, by what
// they must not eat, what they have, what they like and what it costs. And makes a shopping list of what one can buy.
const { AISLES, FOOD, RECIPES, main } = require('./recipes');
const { hit, terms, unknown, USUAL } = require('./allergens');

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const KITCHENS = ['Italian', 'Mexican', 'Asian', 'Indian', 'American', 'Mediterranean'];
const DIETS = ['anything', 'pescatarian', 'vegetarian', 'vegan'];
const OWN = 1000; // recipes of the user's own have numbers from here on
const OTHER = 'Everything else';
const LEAST_KEPT = 60; // days, for what does not spoil

// --- how much, in words that a cook and a shop use ------------------------------------------------
const PARTS = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
const whole = new Set(['clove', 'slice', 'link', 'leaf', 'pinch', 'bunch', 'sprig', 'pack', 'head']);
const ONE_PIECE = new Set(['eggs', 'burger buns', 'flour tortillas', 'corn tortillas', 'naan', 'pita', 'green onion']); // nobody cooks with a third of these
const UNIT_MORE = { leaf: 'leaves', pinch: 'pinches', bunch: 'bunches', box: 'boxes', stick: 'sticks' };
const NO_MORE = new Set(['oz', 'lb', 'tsp', 'tbsp', 'g', 'kg', 'ml', 'l', 'dozen']);
const fraction = (n) => {
  const full = Math.floor(n + 1e-6), [at, sign] = PARTS.reduce((a, b) => (Math.abs(b[0] - (n - full)) < Math.abs(a[0] - (n - full)) ? b : a));
  return at === 1 ? String(full + 1) : `${full || ''}${sign}` || '¼';
};
const units = (unit, n) => (!unit || n <= 1 + 1e-6 || NO_MORE.has(unit) ? unit : UNIT_MORE[unit] || `${unit}s`);
/** For the pan: to the quarter or third, and never "⅛ tbsp" or "12 tsp". */
function measure(n, unit, name) {
  if (n === null || n === undefined) return '';
  if (unit === 'tsp' && n < 0.2) return 'a pinch';
  if (unit === 'tsp' && n >= 3) return measure(n / 3, 'tbsp');
  if (unit === 'tbsp' && n >= 4) return measure(n / 16, 'cup');
  if (whole.has(unit) || ONE_PIECE.has(name)) n = Math.ceil(n - 1e-6);
  else if (['oz', 'g', 'ml'].includes(unit)) n = Math.max(1, Math.round(n));
  return `${fraction(n)} ${units(unit, n)}`.trim();
}
/** For the shop: whole packs of it, as they stand on the shelf. */
function packs(name, n) {
  const f = FOOD[name], count = Math.max(1, Math.ceil(n / f.pack - 1e-6));
  if (f.word === 'lb') return { count, text: `${fraction(count * f.pack)} lb` };
  if (!f.word) return { count, text: String(count) };
  const [word, size] = f.word.split(/, (.+)/), many = count > 1 ? (word.startsWith('pack of') ? word.replace('pack', 'packs') : units(word, count)) : word;
  return { count, text: `${count} ${many}${size ? `, ${size}${count > 1 ? ' each' : ''}` : ''}` };
}
const MORE = { tomato: 'tomatoes', potato: 'potatoes', 'sweet potato': 'sweet potatoes', naan: 'naan' };
const FEWER = { eggs: 'egg', 'burger buns': 'burger bun', 'flour tortillas': 'flour tortilla', 'corn tortillas': 'corn tortilla' };
/** "2 lemons", "1 egg", "½ cup rice": to be read out and to be written down. */
function phrase(name, quantity, unit) {
  const counted = !unit && quantity, one = /^(?:1|[¼⅓½⅔¾])$/.test(quantity);
  const what = !counted || !FOOD[name] ? name : one ? FEWER[name] || name : MORE[name] || (/s$/.test(name) ? name : `${name}s`);
  return `${quantity} ${what}`.trim();
}

// --- the recipes ----------------------------------------------------------------------------------
/** A recipe that they have added, in the form of those in the cookbook: for one person, with its own words beside each food. */
function fromOwn(r) {
  const items = r.items.map((x) => ({ name: x.name, amount: x.amount === null || x.amount === undefined ? null : x.amount / r.servings, unit: x.unit || '', food: x.food, aisle: x.aisle || OTHER, line: x.text }));
  return { id: r.id, name: r.name, minutes: r.minutes, gear: r.gear, from: r.from || '', own: true, items, foods: [...new Set(items.map((x) => x.name))], main: main(items[0].food || items[0].name), steps: r.steps };
}
const cache = new WeakMap();
function book(own = []) {
  if (!own.length) return RECIPES;
  if (!cache.has(own)) cache.set(own, [...RECIPES, ...own.map(fromOwn)]);
  return cache.get(own);
}
const byId = (id, own) => (id >= OWN ? book(own).find((r) => r.id === id) : RECIPES[id]);
/** What is looked through for something they must not eat. In a recipe of their own that is every word of it. */
const said = (r) => (r.own ? [...r.items.map((x) => x.line), r.name, ...r.steps] : r.foods);
const KIND = new Map();
function kind(r) {
  if (!r.own && KIND.has(r.id)) return KIND.get(r.id);
  const has = (what) => said(r).some((food) => hit(food, what, { hidden: false }));
  const k = has('meat') ? 'meat' : has('fish, shellfish') ? 'fish' : has('milk, egg, honey') ? 'vegetarian' : 'vegan';
  if (!r.own) KIND.set(r.id, k);
  return k;
}
const SORT = { meat: 'meat', fish: 'fish', vegetarian: 'green', vegan: 'green' };
const EATS = { anything: ['meat', 'fish', 'vegetarian', 'vegan'], pescatarian: ['fish', 'vegetarian', 'vegan'], vegetarian: ['vegetarian', 'vegan'], vegan: ['vegan'] };

// --- what they have told me -----------------------------------------------------------------------
const plain = (v, max = 300) => String(v || '').trim().slice(0, max);
const num = (v, min, max, fallback) => (Number.isFinite(+v) && +v >= min ? Math.min(max, Math.round(+v)) : fallback);
function card(input = {}) {
  const allergies = String(input.allergies || '').trim();
  if (allergies.length > 450 || /[^a-z0-9 ,;./()'’\-\n]/i.test(allergies) || (allergies && !terms(allergies).length)) throw Error('Write what must not be in it in English, with commas between.');
  const days = DAYS.filter((d) => input.days?.includes(d));
  if (input.days && !days.length) throw Error('Choose at least one day.');
  return { who: plain(input.who, 100), servings: num(input.servings, 1, 16, 2), allergies, dislikes: plain(input.dislikes), fridge: plain(input.fridge, 600),
    gear: ['bowl', 'pan', 'microwave', 'oven'].filter((g) => g === 'bowl' || (input.gear || ['pan']).includes(g)),
    diet: DIETS.includes(input.diet) ? input.diet : 'anything', tastes: KITCHENS.filter((k) => input.tastes?.includes?.(k)),
    minutes: num(input.minutes, 5, 120, 30), budget: num(input.budget, 1, 2000, 55), days: days.length ? days : DAYS.slice(0, 5) };
}
// What somebody means who writes only this. A bare "chicken" is enough for a dish with thighs.
const LOOSELY = { chicken: ['chicken breast', 'chicken thighs'], beef: ['ground beef', 'sirloin steak'], steak: ['sirloin steak'], pork: ['pork chops', 'pork tenderloin'], turkey: ['ground turkey'], sausage: ['Italian sausage'], pepper: ['bell pepper'],
  lettuce: ['romaine lettuce'], cheese: ['cheddar'], scallion: ['green onion'], tortilla: ['flour tortillas', 'corn tortillas'], noodle: ['egg noodles', 'rice noodles'], spaghetti: ['pasta'], squash: ['butternut squash'], oil: ['olive oil', 'canola oil'], broth: ['vegetable broth', 'chicken broth'], bun: ['burger buns'], cream: ['heavy cream'], 'canned tomato': ['crushed tomatoes'], 'curry paste': ['red curry paste'] };
const bare = (s) => s.replace(/^(?:i have |we have |some |the |use first |leftover |a few |a |an |\d+ |fresh )+/g, '').replace(/oes$/, 'o').replace(/s$/, '');
const stocked = (c, name) => {
  const mine = bare(name.toLowerCase());
  return terms(c.fridge).some((item) => bare(item) === mine || LOOSELY[bare(item)]?.includes(name));
};
// Cards are immutable snapshots. Reuse one check per ingredient per card,
// including when calculating alternative plates for the whole week.
const checked = new WeakMap();
function status(c, food) {
  let seen = checked.get(c);
  if (!seen) checked.set(c, seen = new Map());
  if (!seen.has(food)) seen.set(food, { stock: stocked(c, food), allergy: hit(food, c.allergies), dislike: hit(food, c.dislikes, { loose: true }) });
  return seen.get(food);
}
const inFridge = (c, k) => status(c, k).stock;
/** What a dinner uses of what it needs, in dollars. */
const price = (r, c) => r.items.reduce((sum, x) => sum + (inFridge(c, x.name) || !FOOD[x.food || x.name] || x.amount === null ? 0 : (FOOD[x.food || x.name].price / FOOD[x.food || x.name].pack) * x.amount * c.servings), 0);

/** The foods of some dinners put together: what the pan needs of each and what the shop sells. */
function gather(meals, c) {
  const map = new Map();
  for (const r of meals) for (const x of r.items) {
    const food = FOOD[x.food || x.name] && (!r.own || x.food) ? x.food || x.name : null, unit = food ? FOOD[food].unit : x.unit, key = food || `${x.name} ${unit}`;
    const now = map.get(key) || { name: food || x.name, food, unit, amount: 0, aisle: food ? FOOD[food].aisle : x.aisle || OTHER, line: food ? undefined : x.line };
    now.amount = x.amount === null || now.amount === null ? null : now.amount + x.amount * c.servings;
    map.set(key, now);
  }
  const order = [...AISLES, OTHER];
  return [...map.values()].sort((a, b) => order.indexOf(a.aisle) - order.indexOf(b.aisle) || a.name.localeCompare(b.name));
}
function ingredients(meals, c) {
  return gather(meals, c).map(({ name, amount, aisle, unit }) => {
    const quantity = measure(amount, unit, name);
    return { name, amount, aisle, have: inFridge(c, name), quantity, said: phrase(name, quantity, unit) };
  });
}
/** What there is to buy, in whole packs. Oil and spices cost what the dinners use of them: nobody buys a bottle a week. */
function groceries(meals, c) {
  return gather(meals, c).filter((x) => !inFridge(c, x.name)).map(({ name, food, amount, aisle, unit }) => {
    const uses = measure(amount, unit, name);
    if (!food) return { name, amount, aisle, quantity: uses, uses: '', packs: amount ?? 1, cost: null };
    const { count, text } = packs(food, amount), f = FOOD[food];
    return { name, amount, aisle, quantity: text, uses: f.word === 'lb' || !f.word || (f.pack === 1 && amount === count) ? '' : uses, packs: count, cost: f.basic ? (amount / f.pack) * f.price : count * f.price };
  });
}
const total = (list) => list.reduce((sum, x) => sum + (x.cost || 0), 0);

// --- the week -------------------------------------------------------------------------------------
const conflict = (r, c) => (c.allergies ? said(r).filter((food) => status(c, food).allergy) : []);
// By hand they may take one of their own that needs longer than a weekday has: they know it.
const available = (r, c, day, byHand = false) => ((byHand && r.own) || (c.gear.includes(r.gear) && (DAYS.indexOf(day) >= 5 || r.minutes <= c.minutes))) && EATS[c.diet || 'anything'].includes(kind(r)) && !r.foods.some((k) => status(c, k).dislike);
const cut = (s) => (s.length > 60 ? `${s.slice(0, 59)}…` : s);

/**
 * @param old what is kept
 * @param change { day, pick, fast }: only this day, all others stay
 * @param more { own: their recipes, fresh: a new week and not the same one again }
 */
function plan(old, input, change, { own = [], fresh = false, now = Date.now() } = {}) {
  const c = card(input), likes = old.likes || [], ids = {}, excluded = new Set(), all = book(own);
  const menu = c.days.map((d) => byId(old.ids?.[d], own)).filter(Boolean);
  // What was eaten lately, and what they have just swapped away, does not come back at once.
  const recent = [...new Set([...(fresh ? Object.values(old.ids || {}) : change ? [old.ids?.[change.day]] : []), ...(old.recent || [])])].filter(Number.isInteger).slice(0, 28);
  const used = new Set(change ? menu.map((r) => r.id) : []);
  const shared = new Set(), consumed = new Set();
  if (change && !c.days.includes(change.day)) throw Error('Choose a day on the plan.');
  const before = change ? view(old, own) : null;
  if (change) for (const day of c.days) if (day !== change.day) for (const food of byId(old.ids[day], own)?.foods || []) { shared.add(food); consumed.add(food); }
  const meals = change ? c.days.filter((d) => d !== change.day).map((d) => byId(old.ids[d], own)).filter(Boolean) : [];
  let spent = total(groceries(meals, c));
  for (const [at, day] of c.days.entries()) {
    if (change && change.day !== day) { ids[day] = old.ids[day]; continue; }
    const prev = byId(old.ids?.[day], own);
    // Never the same thing two evenings in a row, unless there is nothing else.
    const beside = [ids[c.days[at - 1]], change ? old.ids[c.days[at + 1]] : undefined].map((id) => byId(id, own)).filter(Boolean);
    const fits = all.filter((r) => {
      if (!available(r, c, day, change?.pick !== undefined)) return false;
      const blocked = conflict(r, c);
      if (blocked.length) { for (const k of blocked) excluded.add(cut(k)); return false; }
      if (change?.pick !== undefined) return r.id === change.pick;
      return !change || (r.id !== prev?.id && (!change.fast || !prev || r.minutes < prev.minutes));
    });
    const others = fits.filter((r) => !beside.some((b) => b.main === r.main));
    const left = change ? 1 : c.days.length - Object.keys(ids).length, room = (c.budget - spent) / left;
    const score = (r) => {
      const more = total(groceries([...meals, r], c)) - spent, sort = SORT[kind(r)], over = Math.max(0, price(r, c) * 1.25 - room);
      const stock = r.foods.reduce((n, food) => n + (shared.has(food) ? 1.5 : 0) + (inFridge(c, food) ? (consumed.has(food) ? 1 : 5 + 20 / (FOOD[food]?.keeps || LEAST_KEPT)) : 0), 0);
      return Math.min(stock, 40) + (likes.includes(r.id) ? 6 : 0) + (r.own ? 4 : 0) + (c.tastes?.includes(r.from) ? 7 : 0) - (used.has(r.id) ? 60 : 0) - (recent.includes(r.id) ? (recent.indexOf(r.id) < 9 ? 90 : 30) : 0)
        - meals.filter((m) => m.main === r.main).length * 8 - meals.filter((m) => m.from === r.from).length * 2 - meals.filter((m) => SORT[kind(m)] === sort).length * (sort === 'fish' ? 5 : 3)
        - (FOOD[r.items[0].name]?.aisle === 'Meat & fish' && FOOD[r.items[0].name].keeps < 3 ? at * 0.6 : 0) // fresh fish and meat go to the first days
        - more * 0.15 - Math.min(60, over * 6) - (change?.fast ? r.minutes * 2 : 0) + ((r.id * 37 + at * 11) % 17) / 5;
    };
    const best = (others.length ? others : fits).map((r) => [score(r), r]).sort((a, b) => b[0] - a[0] || a[1].id - b[1].id)[0]?.[1];
    if (!best) throw Error(change?.fast ? 'I have nothing faster for that day. Try Swap, or change your time and equipment.' : 'I have nothing that fits. Try more time or equipment. Keep what must not be in it.');
    ids[day] = best.id;
    used.add(best.id);
    meals.push(best);
    for (const k of best.foods) { shared.add(k); consumed.add(k); }
    spent = total(groceries(meals, c));
  }
  const blocked = [...new Set([...terms(c.fridge).filter((f) => hit(f, c.allergies)), ...menu.flatMap((r) => conflict(r, c).map(cut))])];
  const next = { card: c, ids, likes, excluded: [...excluded], checked: [], blocked, recent, at: change && old.at ? old.at : now };
  // What is bought stays bought, as long as the new week does not need more packs of it.
  const had = new Map((before || (old.card ? view(old, own) : { list: [] })).list.map((r) => [r.name, r.packs]));
  next.checked = view(next, own).list.filter((r) => old.checked?.includes(r.name) && had.get(r.name) >= r.packs).map((r) => r.name);
  return next;
}
function view(state = {}, own = []) {
  const c = state.card || card(), plates = [], alerts = new Set(state.blocked);
  for (const day of c.days) {
    const r = byId(state.ids?.[day], own);
    if (!r) continue;
    const blocked = conflict(r, c);
    if (blocked.length) { for (const k of blocked) alerts.add(cut(k)); continue; }
    const choices = book(own).filter((x) => x !== r && available(x, c, day, true) && !conflict(x, c).length)
      .map((x) => ({ id: x.id, name: x.name, minutes: x.minutes, from: x.own ? 'Your recipes' : x.from, cost: price(x, c) })).sort((a, b) => a.minutes - b.minutes || a.name.localeCompare(b.name));
    const { id, name, minutes, gear, from, foods, steps, timer } = r;
    plates.push({ id, name, minutes, gear, from, foods, steps, timer, main: r.main, own: !!r.own, kind: kind(r), day, choices, liked: !!state.likes?.includes(id), items: ingredients([r], c), cost: price(r, c) });
  }
  const list = groceries(plates.map((p) => byId(p.id, own)), c).map((r) => ({ ...r, done: !!state.checked?.includes(r.name) }));
  return { card: c, plates, list, total: total(list), unpriced: list.filter((x) => x.cost === null).length, alerts: [...alerts], excluded: state.excluded || [], unknown: unknown(c.allergies, Object.keys(FOOD)), at: state.at || 0 };
}
/** Their own recipes for the page, each with what speaks against it by now. */
const mine = (own, c) => own.map((r) => ({ id: r.id, name: r.name, minutes: r.minutes, servings: r.servings, gear: r.gear, from: r.from || '', items: r.items.map((x) => x.text), foods: r.items.map((x) => x.name), steps: r.steps,
  against: c?.allergies ? [...new Set(conflict(fromOwn(r), c).map((food) => status(c, food).allergy))] : [] }));
function shopping(v) {
  return [...AISLES, OTHER].map((a) => [a, ...v.list.filter((i) => i.aisle === a && !i.done).map((i) => i.name + (i.quantity ? ' · ' + i.quantity : ''))])
    .filter((xs) => xs.length > 1).map((xs) => xs.join('\n')).join('\n\n');
}
module.exports = { DAYS, KITCHENS, DIETS, USUAL, OWN, RECIPES, card, plan, view, shopping, hit, kind, mine, fromOwn, measure, packs };
