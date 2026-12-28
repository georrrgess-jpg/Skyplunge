'use strict';
// The cookbook of the dinner planner: what each food is called, sold as and costs, and the recipes themselves.
// Amounts are for one serving. Prices are rounded US grocery prices, good enough to compare two weeks with.
const AISLES = ['Produce', 'Meat & fish', 'Fridge', 'Frozen', 'Cans & jars', 'Grains & bread', 'Pantry'];

// food | what a recipe measures it in | how much of that is in one pack | the pack as it stands on the shelf | its price | days it keeps well
// Weighed foods are sold by the quarter pound. Without a pack one buys the thing itself: a lemon, two onions.
const SHELVES = {
  Produce: `
spinach|cup|5|bag, 5 oz|2.99|3
kale|cup|6|bunch|2.29|5
romaine lettuce|cup|8|head|2.49|5
cabbage|cup|8|head|2.99|14
bok choy|cup|4|bunch|2.49|4
tomato||1||.65|5
cherry tomatoes|cup|2|pack, 1 pint|2.99|5
mushrooms|cup|3|pack, 8 oz|2.49|4
broccoli|cup|3|crown|1.99|5
cauliflower|cup|6|head|3.49|7
green beans|cup|3|bag, 12 oz|2.99|5
asparagus|cup|3|bunch|3.49|3
butternut squash|cup|4|squash|3.99|20
bell pepper||1||1.2|7
cucumber||1||.95|5
zucchini||1||1.1|5
eggplant||1||1.99|5
carrot||1||.25|20
potato||1||.5|20
sweet potato||1||1.1|20
onion||1||.8|30
green onion||6|bunch|1.19|6
avocado||1||1.5|2
lemon||1||.7|15
lime||1||.45|14
garlic|clove|10|head|.79|30
ginger|tsp|12|piece|.99|15
basil|leaf|25|bunch|2.49|2
cilantro|tbsp|16|bunch|1.29|4
parsley|tbsp|16|bunch|1.49|6`,
  'Meat & fish': `
chicken breast|lb|.25|lb|1.13|2
chicken thighs|lb|.25|lb|1.08|2
ground turkey|lb|.25|lb|1.25|2
ground beef|lb|.25|lb|1.5|2
sirloin steak|lb|.25|lb|2.25|3
pork chops|lb|.25|lb|1.13|3
pork tenderloin|lb|.25|lb|1.25|3
ground pork|lb|.25|lb|1.13|2
Italian sausage|link|5|pack of 5|5.49|3
bacon|slice|16|pack, 12 oz|5.99|7
salmon|lb|.25|lb|2.75|1
cod|lb|.25|lb|2.25|1
tilapia|lb|.25|lb|1.5|1
shrimp|lb|.25|lb|2.25|1`,
  Fridge: `
eggs||12|dozen|3.99|21
milk|cup|2|carton, 1 pint|1.49|7
butter|tbsp|8|stick|1.2|40
heavy cream|cup|1|carton, ½ pint|2.49|7
sour cream|tbsp|16|tub, 8 oz|1.99|14
yogurt|cup|2|tub, 16 oz|3.49|10
cheddar|cup|2|bag, 8 oz|2.99|20
mozzarella|oz|8|ball, 8 oz|3.99|7
parmesan|tbsp|16|wedge|4.49|40
feta|oz|6|tub, 6 oz|3.99|10
paneer|oz|8|block, 8 oz|5.49|14
tofu|oz|14|block, 14 oz|2.49|14`,
  Frozen: `
peas|cup|3|bag, 12 oz|1.69|0`,
  'Cans & jars': `
chickpeas|can|1|can|1.1|0
black beans|can|1|can|1.1|0
kidney beans|can|1|can|1.1|0
white beans|can|1|can|1.1|0
lentils|can|1|can|1.5|0
corn|can|1|can|1.1|0
tuna|can|1|can|1.3|0
crushed tomatoes|can|1|can, 15 oz|1.2|0
coconut milk|can|1|can|2.29|0
tomato paste|tbsp|10|small can|1.09|0
salsa|cup|2|jar, 16 oz|2.99|0
vegetable broth|cup|4|carton, 32 oz|2.49|0
chicken broth|cup|4|carton, 32 oz|2.49|0
red curry paste|tbsp|8|jar|3.99|0
peanut butter|tbsp|28|jar|2.99|0
olives|tbsp|16|jar|2.99|0`,
  'Grains & bread': `
rice|cup|4.5|bag, 2 lb|2.49|0
pasta|oz|16|box, 16 oz|1.69|0
gnocchi|oz|16|pack, 16 oz|2.79|0
egg noodles|oz|12|bag, 12 oz|2.29|0
rice noodles|oz|8|pack, 8 oz|2.79|0
couscous|cup|1.5|box, 10 oz|2.49|0
quinoa|cup|2|bag, 12 oz|4.49|0
bread|slice|18|loaf|2.99|5
burger buns||8|pack of 8|2.99|5
flour tortillas||10|pack of 10|2.99|14
corn tortillas||12|pack of 12|1.99|14
naan||2|pack of 2|2.99|5
pita||6|pack of 6|2.79|5
panko|cup|2|box, 8 oz|2.29|0`,
  Pantry: `
olive oil|tbsp|33|bottle|7.99|0
canola oil|tbsp|33|bottle|3.99|0
sesame oil|tsp|30|bottle|3.99|0
sesame seeds|tsp|24|jar|2.99|0
soy sauce|tbsp|20|bottle|2.49|0
rice vinegar|tbsp|24|bottle|2.99|0
mustard|tsp|48|jar|1.99|0
mayonnaise|tbsp|30|jar|3.99|0
ketchup|tbsp|38|bottle|2.79|0
honey|tsp|48|bottle|3.99|0
brown sugar|tsp|96|bag|1.99|0
flour|tbsp|100|bag|2.49|0
cornstarch|tsp|90|box|1.49|0
tahini|tbsp|20|jar|5.49|0
peanuts|tbsp|24|bag|2.49|0
cashews|tbsp|16|bag|4.99|0
cumin|tsp|20|jar|1.99|0
paprika|tsp|20|jar|1.99|0
chili powder|tsp|20|jar|1.99|0
chili flakes|tsp|20|jar|1.99|0
oregano|tsp|20|jar|1.99|0
curry powder|tsp|20|jar|2.49|0
garam masala|tsp|20|jar|2.99|0
turmeric|tsp|20|jar|2.49|0`,
};
const FOOD = {};
for (const [aisle, text] of Object.entries(SHELVES)) for (const line of text.trim().split('\n')) {
  const [name, unit, pack, word, price, keeps] = line.split('|');
  // Oil, spices and sauces last for weeks: a dinner costs what it uses of them, not the bottle.
  const basic = aisle === 'Pantry' && !['peanuts', 'cashews', 'tahini'].includes(name);
  FOOD[name] = { aisle, unit, pack: +pack, word, price: +price, keeps: +keeps, basic };
}

// What a dish is built on, so that two evenings in a row are not the same thing in another sauce.
const SAME = { 'chicken breast': 'chicken', 'chicken thighs': 'chicken', 'ground beef': 'beef', 'sirloin steak': 'beef', 'pork chops': 'pork', 'pork tenderloin': 'pork', 'ground pork': 'pork', 'Italian sausage': 'pork', bacon: 'pork',
  salmon: 'fish', cod: 'fish', tilapia: 'fish', tuna: 'fish', 'black beans': 'beans', 'kidney beans': 'beans', 'white beans': 'beans', gnocchi: 'pasta', 'egg noodles': 'noodles', 'rice noodles': 'noodles', 'sweet potato': 'potato' };
const main = (food) => SAME[food] || food;

// One recipe is: name | minutes from start to table | what it is cooked with | where it comes from | the minutes worth a timer
// then its foods for one serving, the one it is built on first, then a step on each line.
// The place in this list is the number a saved week knows a dish by: new ones go to the end, and none is taken out.
const BOOK = `
Lemon garden bowls|10|bowl|Mediterranean
chickpeas .75, spinach 2, cucumber .5, lemon .5, parsley 1, olive oil 1
Drain the chickpeas in a sieve, rinse them and shake off the water.
Wash and dry the spinach. Tear any large leaves in half.
Cut the cucumber lengthwise, then into thin half moons. Chop the parsley.
Squeeze the lemon into a large bowl. Whisk in the olive oil with a good pinch of salt and black pepper.
Stir in the chickpeas and let them sit in the dressing for 2 minutes.
Toss in the spinach, cucumber and parsley until everything is coated. Taste, and add salt if it needs some.

Sunset tacos|15|pan|Mexican|5
black beans .5, corn .25, corn tortillas 3, avocado .5, lime .5, cumin .5, cilantro 1, canola oil .5
Drain and rinse the black beans and the corn.
Heat the canola oil in a skillet over medium heat. Stir in the cumin for 30 seconds, until it smells toasted.
Add the beans and corn with a splash of water. Cook for 5 minutes, crushing about a third of the beans with a fork.
Halve the avocado, take out the pit and slice it. Chop the cilantro and cut the lime into wedges.
Warm the corn tortillas in a dry pan, 30 seconds a side. Keep them soft in a clean towel.
Fill the tortillas with the beans, then lay the avocado and cilantro on top.
Squeeze lime over everything and eat while the tortillas are warm.

Caprese toast|10|pan|Italian|3
mozzarella 3, bread 2, tomato 1, basil 4, olive oil 1, garlic .5
Slice the mozzarella and tomato and lay them on a paper towel, so the toast stays crisp.
Cut the garlic clove in half.
Brush the bread with half of the olive oil.
Toast the bread in a skillet over medium heat for 3 minutes, turning it once, until golden.
Rub the hot toast with the cut side of the garlic.
Layer mozzarella and tomato on the toast. Season with salt and black pepper.
Tear the basil over it and finish with the rest of the oil.

Smoky rice skillet|30|pan|Mexican|18
black beans .5, rice .33, bell pepper .5, onion .25, corn .25, paprika .5, cumin .5, lime .25, canola oil 1
Rinse the rice. Bring it to a boil with twice as much water and a pinch of salt.
Cover, turn the heat to low and cook for 18 minutes. Let it stand off the heat while you go on.
Dice the onion and bell pepper. Drain the black beans and corn.
Heat the canola oil in a large skillet over medium-high heat. Cook the onion and bell pepper for 6 minutes, until the edges brown.
Stir in the paprika and cumin for 30 seconds.
Add the beans, corn and a splash of water. Simmer for 4 minutes.
Fold in the rice and squeeze in the lime. Season with salt.

Lemon mushroom pasta|25|pan|Italian|6
pasta 3, mushrooms 1.5, spinach 1, garlic 1, lemon .5, parmesan 2, olive oil 1
Bring a large pot of salted water to a boil. Cook the pasta as the box says.
Slice the mushrooms and the garlic.
Heat the olive oil in a wide skillet over medium-high heat. Cook the mushrooms for 6 minutes without stirring much, until brown.
Add the garlic for 1 minute, then season with salt and black pepper.
Scoop out a cup of the pasta water and drain the pasta.
Add the pasta, spinach and a splash of that water to the mushrooms. Toss until the spinach has wilted.
Take the pan off the heat. Stir in the lemon juice and parmesan, with more pasta water if it looks dry.

Crunchy lime salad|12|bowl|Asian
lentils .5, carrot 1, cabbage 1, cucumber .5, lime .5, peanuts 2, cilantro 1, canola oil .5
Drain and rinse the lentils, and let them drip dry.
Peel the carrot and grate it coarsely.
Slice the cabbage as thinly as you can. Rub it with a pinch of salt so it softens.
Cut the cucumber into matchsticks and chop the cilantro.
Whisk the juice of the lime with the canola oil and a pinch of salt.
Toss the lentils and vegetables with the dressing.
Crush the peanuts and scatter them over the salad just before you eat, so they stay crunchy.

Golden potato boats|18|microwave|American|7
potato 1.5, black beans .5, corn .25, yogurt .25, green onion 1, chili powder .25
Scrub the potatoes and prick each one all over with a fork.
Microwave them on a plate for 7 minutes, turning them once. Add a minute at a time until a knife slides in.
Drain the black beans and corn. Mix them with the chili powder and a pinch of salt in a microwave-safe bowl.
Heat the beans for 2 minutes, stirring halfway.
Slice the green onion.
Cut the potatoes open lengthwise, watching for steam, and fluff the insides with a fork.
Spoon in the beans. Top with yogurt and green onion.

Herby couscous|15|pan|Mediterranean|5
couscous .5, feta 1.5, tomato 1, cucumber .5, basil 4, lemon .5, olive oil 1
Boil as much water as you have couscous.
Take the pan off the heat. Stir in the couscous and a pinch of salt, cover and leave it for 5 minutes.
Dice the tomato and cucumber.
Whisk the juice of the lemon with the olive oil, salt and black pepper.
Fluff the couscous with a fork and let the steam out for a minute.
Fold in the vegetables and the dressing.
Tear the basil and crumble the feta over the top.

Creamy chickpea crunch|12|bowl|Mediterranean
chickpeas .75, carrot 1, spinach 1, tahini 1.5, lemon .5, cumin .25, garlic .5
Drain and rinse the chickpeas. Pat them dry.
Peel the carrot into long ribbons with the peeler.
Grate the garlic finely.
Stir the tahini with the juice of the lemon, the garlic, the cumin and a pinch of salt. It thickens at first.
Whisk in cold water, a spoonful at a time, until the sauce runs off the spoon.
Lay out the spinach, carrot and chickpeas and pour the sauce over them.
Toss at the table and season with black pepper.

Tuscan bean pot|25|pan|Italian|10
white beans .75, crushed tomatoes .5, spinach 1, carrot .5, onion .25, garlic 1, basil 3, olive oil 1
Dice the onion and carrot small. Slice the garlic.
Heat the olive oil in a pot over medium heat. Soften the onion and carrot for 6 minutes.
Add the garlic and stir for 1 minute.
Drain the white beans. Add them with the crushed tomatoes and half a can of water.
Simmer for 10 minutes, stirring now and then, until the sauce coats the beans.
Stir in the spinach until it wilts. Season with salt and black pepper.
Tear the basil over the pot and serve.

Tuna cucumber boats|8|bowl|American
tuna 1, cucumber 1, lemon .25, green onion 1, mayonnaise 1, mustard .5
Halve the cucumber lengthwise and scrape out the seeds with a teaspoon.
Sprinkle the cut sides with a pinch of salt.
Drain the tuna well and break it up with a fork.
Slice the green onion finely.
Mix the tuna with the mayonnaise, mustard, green onion and a squeeze of lemon. Season with black pepper.
Pat the cucumber dry and spoon in the tuna.

Bright corn cups|10|bowl|Mexican
black beans .5, corn .5, tomato 1, avocado .5, lime .5, cilantro 1, romaine lettuce 1.5, chili powder .25
Drain the black beans and corn, rinse them and shake off the water.
Dice the tomato and scoop out the watery seeds.
Halve the avocado, take out the pit and dice it.
Whisk the juice of the lime with the chili powder and a pinch of salt.
Chop the cilantro. Toss it with the beans, corn and tomato in the lime juice.
Fold in the avocado last, so it stays in pieces.
Spoon everything into whole romaine lettuce leaves.

Broccoli rice bowls|30|pan|Asian|18
rice .33, broccoli 1.5, carrot .5, eggs 1, soy sauce 1, sesame oil 1, ginger .5, canola oil .5
Rinse the rice. Bring it to a boil with twice as much water, cover, and cook on low for 18 minutes.
Cut the broccoli into small florets and slice the carrot thinly.
Stir the soy sauce, sesame oil and grated ginger together.
Heat the canola oil in a skillet over medium-high heat. Cook the broccoli and carrot for 3 minutes.
Add a splash of water, cover and steam for 3 minutes, until just tender. Move them to a plate.
Fry the eggs in the same pan until the whites are set and the yolks are as firm as you like them.
Fill bowls with rice, vegetables and an egg, and pour the sauce over.

Roasted pepper tray|45|oven|Mediterranean|30
chickpeas .5, bell pepper 1, potato 1, onion .5, paprika .5, cumin .5, olive oil 1.5, lemon .25
Heat the oven to 425°F.
Cut the potatoes into half-inch cubes. Slice the bell pepper and onion into thick strips.
Drain the chickpeas and dry them on a towel, so they turn crisp.
Toss everything on a sheet pan with the olive oil, paprika, cumin and salt. Spread it out in one layer.
Roast for 30 minutes, turning everything halfway through.
Test a potato with a knife. Give the pan 5 more minutes if it resists.
Squeeze the lemon over the tray and serve.

Lentil lime cups|8|bowl|American
lentils .75, avocado .5, cucumber .5, romaine lettuce 1.5, lime .5, green onion 1, olive oil 1
Drain and rinse the lentils, and let them drip dry.
Dice the cucumber. Slice the green onion.
Whisk the juice of the lime with the olive oil, salt and black pepper.
Stir the lentils, cucumber and green onion into the dressing.
Halve the avocado, take out the pit, dice it and fold it in.
Spoon the lentils into whole romaine lettuce leaves.

Tomato basil pasta|25|pan|Italian|12
pasta 3, crushed tomatoes .75, garlic 1, basil 5, parmesan 2, olive oil 1, chili flakes .125
Slice the garlic thinly.
Warm the olive oil and garlic in a skillet over medium-low heat for 2 minutes. Don’t let it brown.
Stir in the crushed tomatoes, the chili flakes and a pinch of salt. Simmer for 12 minutes.
Meanwhile, cook the pasta in plenty of salted water, one minute less than the box says.
Scoop out a cup of the pasta water and drain the pasta.
Finish the pasta in the sauce for 1 minute, loosened with a splash of that water.
Tear in the basil and serve with the parmesan.

Pepper crunch|10|bowl|Mediterranean
chickpeas .5, bell pepper 1, carrot 1, feta 1.5, olives 1, lemon .5, olive oil 1, oregano .25
Drain and rinse the chickpeas.
Dice the bell pepper. Peel and grate the carrot.
Halve the olives.
Whisk the juice of the lemon with the olive oil, oregano, salt and black pepper.
Toss the chickpeas, bell pepper, carrot and olives in the dressing.
Crumble the feta over the top and serve.

Garden soup|35|pan|American|15
lentils .5, potato 1, carrot 1, broccoli 1, onion .25, garlic 1, vegetable broth 1.5, olive oil 1
Dice the onion, carrot and potato into small, even cubes. Chop the garlic.
Heat the olive oil in a pot over medium heat. Soften the onion and carrot for 5 minutes.
Stir in the garlic for 1 minute.
Add the potato and vegetable broth. Simmer, covered, for 15 minutes.
Drain the lentils and cut the broccoli into small florets. Add both and simmer for 5 more minutes.
Crush a few potatoes against the side of the pot to thicken the soup.
Season with salt and black pepper.

Lemon pea pilaf|30|pan|Mediterranean|18
rice .33, peas .75, onion .25, feta 1.5, lemon .5, vegetable broth .67, olive oil 1, parsley 1
Rinse the rice and drain it well. Dice the onion finely.
Heat the olive oil in a pot over medium heat. Soften the onion for 4 minutes.
Stir in the rice until every grain is coated, about 1 minute.
Pour in the vegetable broth, bring to a boil and cover. Cook on low for 18 minutes.
Scatter the peas on top for the last 4 minutes, still covered.
Grate a little lemon zest and chop the parsley.
Fluff the rice with a fork. Fold in the zest, the parsley, a squeeze of lemon and the crumbled feta.

Garden quinoa|30|pan|Mediterranean|15
quinoa .33, chickpeas .5, cherry tomatoes .5, cucumber .5, basil 4, lemon .5, olive oil 1
Rinse the quinoa in a fine sieve until the water runs clear.
Bring it to a boil with twice as much water and a pinch of salt. Cover and cook on low for 15 minutes.
Take it off the heat and leave it covered for 5 minutes, then fluff it and let it cool a little.
Halve the cherry tomatoes and dice the cucumber. Drain and rinse the chickpeas.
Whisk the juice of the lemon with the olive oil, salt and black pepper.
Toss the quinoa with the vegetables, chickpeas and dressing.
Tear the basil over the top.

Smoky tofu bites|25|pan|Asian|8
tofu 5, broccoli 1.5, cornstarch 2, paprika .5, soy sauce 1, lime .25, canola oil 1.5
Press the tofu between paper towels for 5 minutes, then cut it into bite-size cubes.
Toss the cubes with the cornstarch, paprika and a pinch of salt.
Heat the canola oil in a nonstick skillet over medium-high heat.
Cook the tofu for 8 minutes, turning it, until crisp on most sides. Lift it out.
Break the broccoli into small florets. Add them to the pan with a splash of water, cover and steam for 4 minutes.
Return the tofu, pour in the soy sauce and toss for 30 seconds.
Finish with a squeeze of lime.

Sweet potato stacks|20|microwave|American|8
sweet potato 1, lentils .5, tomato .5, yogurt .25, cumin .5, cilantro 1, lime .25
Scrub the sweet potatoes and prick them all over with a fork.
Microwave them on a plate for 8 minutes, turning them once. Add a minute at a time until they feel soft.
Drain the lentils and dice the tomato.
Mix both with the cumin and a pinch of salt in a microwave-safe bowl. Heat for 2 minutes.
Stir a squeeze of lime into the yogurt. Chop the cilantro.
Split the sweet potatoes, watching for steam, and press the ends so they open up.
Pile on the lentils, then the lime yogurt and cilantro.

Two bean chili|35|pan|American|20
black beans .5, white beans .5, crushed tomatoes .75, onion .5, bell pepper .5, garlic 1, chili powder 1, cumin .5, canola oil 1
Dice the onion and bell pepper. Chop the garlic.
Heat the canola oil in a pot over medium heat. Cook the onion and bell pepper for 6 minutes.
Stir in the garlic, chili powder and cumin for 1 minute.
Drain the black beans and white beans. Add them with the crushed tomatoes and half a can of water.
Simmer uncovered for 20 minutes, stirring now and then.
Crush some beans against the pot if you like it thicker.
Season with salt and let it stand for 5 minutes. It tastes better for it.

Zucchini ribbons|18|pan|Italian|4
zucchini 1.5, white beans .5, garlic 1, lemon .5, parmesan 2, basil 3, olive oil 1
Shave the zucchini into long ribbons with a peeler, and stop at the seeds.
Drain and rinse the white beans. Slice the garlic.
Heat the olive oil in a wide skillet over medium heat. Cook the garlic for 1 minute.
Add the beans and warm them through for 3 minutes.
Add the zucchini with a pinch of salt. Toss for 4 minutes, until it bends but still has a bite.
Take the pan off the heat and stir in the lemon juice and most of the parmesan.
Serve with the torn basil and the rest of the parmesan.

Baked vegetable couscous|40|oven|Mediterranean|25
couscous .5, zucchini 1, bell pepper .5, onion .5, chickpeas .5, cumin .5, olive oil 1.5, lemon .5
Heat the oven to 425°F.
Cut the zucchini, bell pepper and onion into one-inch pieces. Drain the chickpeas.
Toss them on a sheet pan with the olive oil, cumin, salt and black pepper.
Roast for 25 minutes, turning everything once, until the edges are dark.
Pour as much boiling water as you have couscous over it in a bowl. Cover for 5 minutes.
Fluff the couscous with a fork and squeeze in half of the lemon.
Pile the vegetables on top and finish with the rest of the lemon.

Tuna bean bowls|10|bowl|Mediterranean
tuna 1, white beans .5, spinach 1.5, tomato 1, olives 1, lemon .5, olive oil 1
Drain the tuna. Drain and rinse the white beans.
Dice the tomato and halve the olives.
Whisk the juice of the lemon with the olive oil, salt and black pepper in a large bowl.
Stir in the beans, tomato and olives.
Fold in the spinach.
Flake the tuna over the top in large pieces, so it doesn’t turn to paste.

Lemon garlic chicken|25|pan|American|12
chicken breast .4, green beans 1.5, garlic 2, lemon .5, butter 1, olive oil 1, parsley 1
Slice thick chicken breasts through the middle, so all the pieces are about half an inch thick. Season both sides with salt and black pepper.
Trim the green beans. Slice the garlic and chop the parsley.
Heat the olive oil in a large skillet over medium-high heat. Cook the chicken for 6 minutes a side.
Check the thickest piece with a thermometer: chicken is done at 165°F. Move it to a plate.
Add the green beans and a splash of water to the pan. Cover and steam for 5 minutes.
Push the beans aside. Melt the butter with the garlic for 1 minute.
Stir in the lemon juice, then return the chicken and turn it in the sauce. Finish with the parsley.

Chicken fajitas|25|pan|Mexican|8
chicken breast .33, bell pepper 1, onion .5, flour tortillas 2, chili powder 1, cumin .5, lime .5, sour cream 1, canola oil 1.5
Slice the chicken into thin strips across the grain.
Toss it with the chili powder, cumin, half of the lime juice and a pinch of salt.
Slice the bell pepper and onion into strips.
Heat half of the canola oil in a large skillet over high heat. Cook the vegetables for 5 minutes, until charred in spots. Lift them out.
Add the rest of the oil and the chicken. Cook for 8 minutes, turning, until no pink is left and it reaches 165°F.
Return the vegetables for 1 minute and squeeze in the rest of the lime.
Warm the flour tortillas in a dry pan. Fill them and top with sour cream.

Sheet pan chicken and potatoes|50|oven|American|15
chicken thighs .4, potato 1.5, broccoli 1, garlic 2, paprika .5, oregano .5, lemon .25, olive oil 1.5
Heat the oven to 425°F.
Cut the potatoes into one-inch pieces. Toss them on a sheet pan with half of the olive oil and salt. Roast for 10 minutes.
Mix the paprika, oregano, chopped garlic and the rest of the oil. Rub it over the chicken thighs with salt and black pepper.
Set the chicken among the potatoes and roast for 15 minutes.
Cut the broccoli into florets, add them to the pan and turn them in the fat.
Roast for 10 more minutes, until the chicken reads 165°F at its thickest part.
Squeeze the lemon over the pan and let it rest for 3 minutes.

Chicken tikka skillet|35|pan|Indian|12
chicken thighs .35, yogurt .25, crushed tomatoes .5, onion .5, garlic 1, ginger 1, garam masala 1, heavy cream .125, rice .33, canola oil 1
Cut the chicken into bite-size pieces. Mix it with the yogurt, half of the garam masala and a good pinch of salt.
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Dice the onion. Grate the garlic and ginger.
Heat the canola oil in a wide skillet over medium-high heat. Brown the chicken for 5 minutes and lift it out.
Cook the onion in the same pan for 5 minutes. Add the garlic, ginger and the rest of the garam masala for 1 minute.
Stir in the crushed tomatoes and scrape up the brown bits. Return the chicken and simmer for 12 minutes, until it reaches 165°F.
Stir in the heavy cream, season with salt and serve over the rice.

Coconut chicken curry|35|pan|Indian|15
chicken thighs .35, coconut milk .5, spinach 1, onion .5, garlic 1, ginger 1, curry powder 1.5, rice .33, lime .25, canola oil 1
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Cut the chicken into bite-size pieces and season with salt. Dice the onion, and grate the garlic and ginger.
Heat the canola oil in a pot over medium heat. Soften the onion for 5 minutes.
Stir in the garlic, ginger and curry powder for 1 minute.
Add the chicken and turn it in the spices for 2 minutes.
Pour in the coconut milk and simmer for 15 minutes, until the chicken reads 165°F.
Stir in the spinach until it wilts, add a squeeze of lime and serve over the rice.

Honey soy chicken|25|pan|Asian|10
chicken thighs .4, broccoli 1.5, soy sauce 1.5, honey 2, garlic 1, cornstarch 1, sesame seeds .5, canola oil 1
Cut the chicken into bite-size pieces, pat them dry and season with black pepper.
Mix the soy sauce, honey, grated garlic, cornstarch and two spoonfuls of water.
Cut the broccoli into small florets.
Heat the canola oil in a large skillet over medium-high heat. Cook the chicken for 10 minutes, turning, until brown and 165°F inside.
Add the broccoli with a splash of water, cover and steam for 3 minutes.
Stir the sauce, pour it in and let it bubble for 1 minute, until it turns glossy.
Scatter the sesame seeds over the top.

Chicken noodle soup|35|pan|American|15
chicken breast .33, egg noodles 1.5, carrot 1, onion .25, garlic 1, chicken broth 2, parsley 1, olive oil 1
Dice the onion and slice the carrot into thin coins. Chop the garlic.
Heat the olive oil in a pot over medium heat. Soften the onion and carrot for 5 minutes, then add the garlic for 1 minute.
Pour in the chicken broth and bring it to a simmer.
Lay in the whole chicken breasts. Simmer gently for 15 minutes, until they read 165°F.
Lift out the chicken. Boil the egg noodles in the broth as the bag says.
Shred the chicken with two forks and return it to the pot.
Chop the parsley and stir it in. Season with salt and black pepper.

Pesto-style chicken pasta|30|pan|Italian|10
chicken breast .25, pasta 3, basil 8, parmesan 2, garlic 1, lemon .25, cherry tomatoes .5, olive oil 2
Cook the pasta in plenty of salted water as the box says. Keep a cup of the water.
Dice the chicken and season it with salt and black pepper.
Heat a third of the olive oil in a skillet over medium-high heat. Cook the chicken for 10 minutes, turning, until it reaches 165°F.
Chop the basil and garlic together very finely. Stir in the parmesan, the lemon juice and the rest of the oil.
Halve the cherry tomatoes and warm them with the chicken for 1 minute.
Drain the pasta. Toss it with the chicken and basil sauce off the heat.
Loosen the sauce with a little pasta water and serve.

Crispy chicken cutlets|30|pan|American|8
chicken breast .4, panko .33, eggs .5, flour 1, paprika .25, lemon .25, romaine lettuce 1.5, canola oil 2
Slice the chicken breasts through the middle and press them to half an inch thick. Season with salt.
Put the flour, the beaten eggs and the panko in three shallow bowls. Stir the paprika into the panko.
Turn each piece in flour, then egg, then panko, pressing the crumbs on.
Heat the canola oil in a large skillet over medium heat until a crumb sizzles in it.
Fry the chicken for 4 minutes a side, until golden and 165°F inside. Work in batches so the pan stays hot.
Drain the cutlets on a rack or paper towels and sprinkle with salt.
Tear the romaine lettuce, dress it with lemon juice and salt, and serve it alongside.

Greek chicken pitas|25|pan|Mediterranean|10
chicken breast .33, pita 1, yogurt .25, cucumber .5, tomato .5, oregano .5, garlic .5, lemon .25, olive oil 1
Cut the chicken into thin strips. Toss it with half of the olive oil, the oregano, salt and black pepper.
Grate half of the cucumber and squeeze out the water in your hands. Slice the rest.
Mix the yogurt with the grated cucumber, grated garlic, a squeeze of lemon and a pinch of salt.
Heat the rest of the oil in a skillet over medium-high heat. Cook the chicken for 10 minutes, turning, until it reaches 165°F.
Slice the tomato.
Warm the pita in the hot pan for 30 seconds a side.
Fill the pitas with chicken, tomato and cucumber, and spoon the yogurt sauce over.

Chicken quesadillas|20|pan|Mexican|6
chicken breast .25, cheddar .5, flour tortillas 2, bell pepper .5, green onion 1, chili powder .5, salsa .25, canola oil 1
Dice the chicken small. Season it with the chili powder and salt.
Dice the bell pepper and slice the green onion.
Heat half of the canola oil in a skillet over medium-high heat. Cook the chicken and bell pepper for 6 minutes, until the chicken reaches 165°F.
Scatter cheddar over half of each flour tortilla. Add the chicken, bell pepper and green onion, then a little more cheddar, and fold.
Wipe the pan and heat the rest of the oil over medium heat. Cook the quesadillas for 2 minutes a side, until crisp.
Let them stand for a minute so the cheese sets, then cut them into wedges.
Serve with the salsa.

Cashew chicken stir-fry|30|pan|Asian|18
chicken breast .33, cashews 2, bell pepper 1, green onion 2, garlic 1, ginger 1, soy sauce 1.5, honey 1, cornstarch 1, rice .33, canola oil 1
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Dice the chicken and the bell pepper. Slice the green onion, and grate the garlic and ginger.
Mix the soy sauce, honey, cornstarch and two spoonfuls of water.
Toast the cashews in a dry skillet over medium heat for 2 minutes. Tip them out.
Heat the canola oil over high heat. Stir-fry the chicken for 6 minutes, then add the bell pepper, garlic and ginger for 2 minutes.
Check that the chicken reads 165°F. Stir the sauce, pour it in and let it thicken for 1 minute.
Stir in the cashews and green onion and serve over the rice.

Weeknight beef chili|40|pan|American|25
ground beef .25, kidney beans .5, crushed tomatoes .75, onion .5, garlic 1, chili powder 1.5, cumin .5, cheddar .125, canola oil .5
Dice the onion and chop the garlic.
Heat the canola oil in a pot over medium-high heat. Brown the ground beef for 6 minutes, breaking it up.
Add the onion and cook for 4 minutes. Spoon off extra fat.
Stir in the garlic, chili powder and cumin for 1 minute.
Drain the kidney beans. Add them with the crushed tomatoes and half a can of water.
Simmer for 25 minutes, stirring now and then, until thick. The beef should be past 160°F by then.
Season with salt and serve with the cheddar on top.

Classic cheeseburgers|25|pan|American|4
ground beef .33, burger buns 1, cheddar .25, tomato .5, onion .25, romaine lettuce .5, ketchup 1, mustard 1
Divide the ground beef into even balls and press them into patties a little wider than the burger buns. Press a dent into the middle of each.
Slice the tomato and onion thinly. Tear the romaine lettuce.
Heat a heavy skillet over medium-high heat until a drop of water dances. Season the patties with salt and black pepper.
Cook for 4 minutes without pressing them. Turn them and cook for 3 minutes more.
Lay the cheddar on top and cover for 1 minute. Ground beef is done at 160°F.
Toast the burger buns, cut side down, in the hot pan.
Spread ketchup and mustard on the buns and stack the lettuce, tomato, patty and onion.

Beef and broccoli|30|pan|Asian|18
sirloin steak .33, broccoli 2, soy sauce 1.5, garlic 1, ginger 1, brown sugar 1, cornstarch 1.5, rice .33, canola oil 1
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Slice the steak very thinly across the grain. Toss it with half of the cornstarch and a spoonful of the soy sauce.
Mix the rest of the soy sauce and cornstarch with the brown sugar, grated garlic, grated ginger and a few spoonfuls of water.
Cut the broccoli into florets. Steam them in a skillet with a splash of water, covered, for 3 minutes. Lift them out and dry the pan.
Heat the canola oil over high heat. Sear the steak in one layer for 1 minute a side.
Return the broccoli, pour in the sauce and stir for 1 minute, until it coats everything.
Serve over the rice.

Ground beef tacos|20|pan|Mexican|7
ground beef .25, corn tortillas 3, onion .25, garlic 1, chili powder 1, cumin .5, romaine lettuce .5, cheddar .25, salsa .25
Dice the onion and chop the garlic.
Brown the ground beef in a skillet over medium-high heat for 7 minutes, breaking it up. It is done at 160°F.
Spoon off extra fat. Add the onion and cook for 3 minutes.
Stir in the garlic, chili powder, cumin and a splash of water. Simmer for 2 minutes and season with salt.
Shred the romaine lettuce.
Warm the corn tortillas in a dry pan, 30 seconds a side.
Fill the tortillas with beef and top with cheddar, lettuce and salsa.

Spaghetti with meat sauce|45|pan|Italian|25
ground beef .25, pasta 3, crushed tomatoes .75, onion .25, carrot .5, garlic 1, tomato paste 1, parmesan 1, oregano .25, olive oil 1
Dice the onion and carrot very finely. Chop the garlic.
Heat the olive oil in a wide pot over medium heat. Soften the onion and carrot for 6 minutes.
Turn up the heat, add the ground beef and brown it for 6 minutes, breaking it up.
Stir in the garlic, tomato paste and oregano for 1 minute.
Add the crushed tomatoes and half a can of water. Simmer for 25 minutes, stirring now and then. The beef is well past 160°F by then.
Meanwhile, cook the pasta in salted water as the box says, and drain it. Spaghetti is the classic shape.
Toss the pasta with the sauce, season with salt and serve with the parmesan.

Steak with garlic potatoes|35|pan|American|10
sirloin steak .5, potato 1.5, garlic 1, butter 1, spinach 1.5, olive oil 1
Take the steak out of the fridge, pat it dry and season it well with salt and black pepper.
Dice the potatoes into half-inch cubes. Boil them in salted water for 5 minutes and drain them well.
Heat half of the olive oil in a skillet over medium-high heat. Fry the potatoes for 10 minutes, until golden. Lift them out.
Heat the rest of the oil over high heat. Cook the steak for 4 minutes a side for a one-inch piece.
Check with a thermometer: 145°F is medium. Let it rest on a board for 5 minutes.
Melt the butter with the sliced garlic over medium heat, add the spinach and stir until it wilts.
Slice the steak across the grain and serve it with the potatoes and spinach.

Korean-style beef bowls|25|pan|Asian|7
ground beef .25, rice .33, soy sauce 1.5, brown sugar 2, garlic 1, ginger 1, sesame oil 1, green onion 1, cucumber .5, chili flakes .125
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Slice the cucumber and toss it with a pinch of salt. Slice the green onion.
Mix the soy sauce, brown sugar, sesame oil and chili flakes. Grate in the garlic and ginger.
Brown the ground beef in a skillet over medium-high heat for 7 minutes, breaking it up, until it reaches 160°F.
Spoon off extra fat and pour in the sauce. Let it bubble for 2 minutes, until sticky.
Drain the cucumber.
Serve the beef over the rice with the cucumber and green onion.

Stuffed peppers|50|oven|American|25
ground beef .25, bell pepper 1, rice .25, crushed tomatoes .5, onion .25, cheddar .25, oregano .5, olive oil .5
Heat the oven to 400°F. Boil the rice in plenty of salted water for 12 minutes and drain it.
Halve the bell peppers through the stem and scrape out the seeds. Lay them cut side up in a baking dish.
Dice the onion. Soften it in the olive oil in a skillet for 4 minutes.
Add the ground beef and brown it for 6 minutes. Stir in the oregano, half of the crushed tomatoes and the rice. Season with salt.
Fill the peppers. Pour the rest of the tomatoes and a splash of water around them.
Cover with foil and bake for 25 minutes, until the filling reads 160°F.
Scatter the cheddar over the top and bake uncovered for 5 more minutes.

Philly-style steak sandwiches|35|pan|American|8
sirloin steak .33, bread 2, bell pepper .5, onion .5, mushrooms .5, mozzarella 1.5, canola oil 1
Put the steak in the freezer for 10 minutes while you cut the vegetables. It slices better cold.
Slice the bell pepper, onion and mushrooms thinly.
Heat half of the canola oil in a large skillet over medium-high heat. Cook the vegetables for 8 minutes, until soft and brown. Lift them out.
Slice the steak as thinly as you can and season it with salt and black pepper.
Heat the rest of the oil over high heat. Cook the steak for 3 minutes, turning it once.
Return the vegetables, lay sliced mozzarella over the top and cover for 1 minute, until it melts.
Toast the bread and pile everything on.

Garlic pork chops|25|pan|American|10
pork chops .4, green beans 1.5, garlic 2, butter 1, mustard 1, honey 1, olive oil 1
Pat the pork chops dry and season both sides with salt and black pepper.
Trim the green beans and slice the garlic. Mix the mustard, honey and a spoonful of water.
Heat the olive oil in a skillet over medium-high heat. Cook the chops for 5 minutes a side for one-inch chops.
Check the thickest part: pork chops are done at 145°F. Let them rest for 3 minutes.
Add the green beans and a splash of water to the pan. Cover and steam for 5 minutes, then plate them.
Melt the butter with the garlic for 1 minute. Stir in the honey mustard.
Pour the sauce over the chops and beans.

Sweet and sour pork|30|pan|Asian|18
pork tenderloin .33, bell pepper 1, onion .5, ketchup 2, rice vinegar 1.5, brown sugar 2, soy sauce .5, cornstarch 1.5, rice .33, canola oil 1
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Cut the pork into bite-size cubes. Toss it with two thirds of the cornstarch and a pinch of salt.
Cut the bell pepper and onion into squares.
Mix the ketchup, rice vinegar, brown sugar, soy sauce, the rest of the cornstarch and a few spoonfuls of water.
Heat the canola oil in a large skillet over high heat. Brown the pork for 6 minutes, until it reaches 145°F. Lift it out.
Stir-fry the bell pepper and onion for 3 minutes. Pour in the sauce and let it bubble until glossy.
Return the pork, toss and serve over the rice.

Pork and cabbage stir-fry|20|pan|Asian|6
ground pork .25, cabbage 2, carrot .5, egg noodles 2, garlic 1, ginger 1, soy sauce 1.5, sesame oil 1, green onion 1
Boil the egg noodles as the bag says. Drain and rinse them.
Slice the cabbage and green onion thinly. Cut the carrot into matchsticks.
Brown the ground pork in a large skillet over medium-high heat for 6 minutes, breaking it up, until it reaches 160°F.
Grate in the garlic and ginger and stir for 1 minute.
Add the cabbage and carrot. Stir-fry for 4 minutes, until just soft.
Add the noodles, soy sauce and sesame oil. Toss for 2 minutes, until hot.
Scatter the green onion over the top.

Sausage and white bean skillet|25|pan|Italian|10
Italian sausage 1, white beans .5, kale 1.5, onion .25, garlic 1, crushed tomatoes .25, olive oil .5, lemon .25
Slice the sausages into thick coins. Dice the onion and chop the garlic.
Strip the kale from its stems and tear the leaves.
Heat the olive oil in a large skillet over medium-high heat. Cook the sausage for 10 minutes, turning, until brown and 160°F inside.
Add the onion for 4 minutes, then the garlic for 1 minute.
Drain the white beans. Add them with the crushed tomatoes and a splash of water.
Stir in the kale, cover and cook for 4 minutes, until tender.
Squeeze in the lemon and season with black pepper.

Sausage pepper tray|40|oven|Italian|25
Italian sausage 1.5, bell pepper 1, onion .5, potato 1, oregano .5, olive oil 1
Heat the oven to 425°F.
Cut the potatoes into half-inch pieces. Cut the bell pepper and onion into thick strips.
Toss the vegetables on a sheet pan with the olive oil, oregano, salt and black pepper.
Prick the sausages once each and set them on top.
Roast for 25 minutes, turning everything halfway through.
Check a sausage with a thermometer: it is done at 160°F. The potatoes should give to a knife.
Rest for 2 minutes and spoon the juices from the pan over the plates.

Pork tenderloin with squash|50|oven|American|15
pork tenderloin .4, butternut squash 1.5, onion .5, mustard 1, honey 1, paprika .5, olive oil 1
Heat the oven to 425°F.
Cut the butternut squash into one-inch cubes and the onion into wedges. Toss them on a sheet pan with half of the olive oil and salt.
Roast the vegetables for 10 minutes while you prepare the pork.
Pat the pork dry and rub it with the paprika, salt and the rest of the oil. Mix the mustard and honey.
Set the pork among the vegetables and roast for 15 minutes.
Brush it with the honey mustard and roast for 10 more minutes, until the middle reads 145°F.
Let the pork rest for 5 minutes, then slice it into thick rounds.

Bacon and egg pasta|25|pan|Italian|7
bacon 2, pasta 3, eggs 1, parmesan 3, garlic .5, peas .25
Bring a large pot of salted water to a boil and cook the pasta as the box says.
Cut the bacon into strips. Cook it in a cold skillet over medium heat for 7 minutes, until crisp.
Beat the eggs with the parmesan and plenty of black pepper.
Add the garlic, crushed, to the bacon for 1 minute. Take the pan off the heat.
Drop the peas into the pasta for the last minute. Scoop out a cup of the water, then drain.
Toss the pasta with the bacon, then pour in the eggs and stir fast with a splash of hot water, until the sauce is thick and glossy.
Set the pan over the lowest heat for a minute if it looks runny. Eggs are safe at 160°F.

BLT chopped salad|18|pan|American|8
bacon 3, romaine lettuce 3, cherry tomatoes 1, avocado .5, bread 1, mayonnaise 1.5, lemon .25
Cut the bacon into strips. Cook it in a skillet over medium heat for 8 minutes, until crisp. Drain it on paper towels.
Cube the bread and toast it in the bacon fat until golden.
Halve the cherry tomatoes. Chop the romaine lettuce.
Whisk the mayonnaise with the lemon juice, a spoonful of water and black pepper.
Halve the avocado, take out the pit and slice it.
Toss the lettuce and tomatoes with the dressing.
Top with the bacon, bread cubes and avocado.

Turkey lettuce wraps|20|pan|Asian|7
ground turkey .33, romaine lettuce 2, carrot .5, green onion 1, garlic 1, ginger 1, soy sauce 1.5, rice vinegar .5, honey 1, canola oil .5
Grate the carrot. Slice the green onion, and grate the garlic and ginger.
Mix the soy sauce, rice vinegar and honey.
Heat the canola oil in a skillet over medium-high heat. Brown the ground turkey for 7 minutes, breaking it up, until it reaches 165°F.
Stir in the garlic and ginger for 1 minute.
Add the carrot and the sauce. Simmer for 2 minutes, until most of the liquid is gone.
Separate, wash and dry the romaine lettuce leaves.
Spoon the turkey into the leaves and top with the green onion.

Turkey sweet potato skillet|30|pan|American|12
ground turkey .33, sweet potato 1, black beans .25, onion .25, chili powder 1, cumin .5, cheddar .125, canola oil 1
Peel the sweet potato and cut it into half-inch cubes. Dice the onion.
Heat the canola oil in a large skillet over medium heat. Cook the sweet potato for 12 minutes, covered, stirring now and then.
Push it to the side. Brown the ground turkey with the onion for 7 minutes, breaking it up, until it reaches 165°F.
Stir in the chili powder and cumin for 30 seconds.
Drain the black beans and add them with a splash of water. Simmer for 3 minutes.
Season with salt and mix everything.
Scatter the cheddar over the top and cover for a minute, until it melts.

Turkey meatball pasta|40|pan|Italian|15
ground turkey .3, pasta 2.5, crushed tomatoes .75, panko .125, eggs .25, garlic 1, parmesan 1.5, oregano .5, olive oil 1
Mix the ground turkey with the panko, egg, half of the parmesan, half of the oregano, salt and black pepper. Don’t overwork it.
Roll the mix into balls the size of a walnut with wet hands.
Heat the olive oil in a wide skillet over medium-high heat. Brown the meatballs for 5 minutes, turning them.
Add the chopped garlic for 1 minute, then the crushed tomatoes and the rest of the oregano.
Cover and simmer for 15 minutes, until a meatball reads 165°F in the middle.
Meanwhile, cook the pasta in salted water as the box says, and drain it.
Toss the pasta with the sauce and serve with the rest of the parmesan.

Lemon butter salmon|20|pan|American|4
salmon .35, asparagus 1.5, lemon .5, butter 1, garlic 1, olive oil .5
Pat the salmon dry and season it with salt and black pepper.
Snap off the woody ends of the asparagus. Slice the garlic.
Heat the olive oil in a nonstick skillet over medium-high heat. Lay in the salmon, skin side up, for 4 minutes.
Turn it and cook for 4 more minutes. It is done at 145°F, when it flakes with a fork. Move it to a plate.
Add the asparagus and a splash of water to the pan. Cover for 4 minutes.
Melt the butter with the garlic for 1 minute and stir in the lemon juice.
Pour the lemon butter over the salmon and asparagus.

Teriyaki-style salmon bowls|30|pan|Asian|18
salmon .33, rice .33, soy sauce 1.5, honey 2, ginger 1, cucumber .5, avocado .5, sesame seeds .5, canola oil .5
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Mix the soy sauce, honey and grated ginger.
Slice the cucumber. Halve the avocado, take out the pit and slice it.
Pat the salmon dry and season it with black pepper.
Heat the canola oil in a nonstick skillet over medium-high heat. Cook the salmon for 4 minutes a side, until it reaches 145°F.
Pour in the sauce and spoon it over the fish for 1 minute, until sticky.
Serve over the rice with the cucumber and avocado, and scatter the sesame seeds over.

Baked cod with tomatoes|30|oven|Mediterranean|15
cod .4, cherry tomatoes 1, olives 1.5, garlic 1, lemon .25, oregano .5, olive oil 1, bread 1
Heat the oven to 400°F.
Halve the cherry tomatoes and olives. Slice the garlic.
Toss them in a baking dish with half of the olive oil, the oregano and salt. Bake for 8 minutes.
Pat the cod dry and season it with salt and black pepper.
Lay the fish on the tomatoes, drizzle it with the rest of the oil and bake for 12 to 15 minutes.
It is done at 145°F, when it flakes easily.
Squeeze the lemon over it and serve with toasted bread for the juices.

Fish tacos with lime slaw|25|pan|Mexican|6
tilapia .33, corn tortillas 3, cabbage 1, lime .5, sour cream 1.5, chili powder .5, cumin .25, cilantro 1, canola oil 1
Slice the cabbage thinly. Rub it with half of the lime juice and a pinch of salt.
Chop the cilantro and stir it into the cabbage.
Pat the tilapia dry. Rub it with the chili powder, cumin and salt.
Heat the canola oil in a nonstick skillet over medium-high heat. Cook the fish for 3 minutes a side, until it flakes and reaches 145°F.
Stir the rest of the lime juice into the sour cream.
Warm the corn tortillas in a dry pan, 30 seconds a side.
Break up the fish, fill the tortillas and top with the slaw and the lime cream.

Garlic shrimp pasta|25|pan|Italian|4
shrimp .3, pasta 3, garlic 2, butter 1, lemon .5, parsley 1, chili flakes .125, olive oil 1
Cook the pasta in plenty of salted water as the box says. Keep a cup of the water.
Peel the shrimp if needed, pat them dry and season with salt.
Slice the garlic and chop the parsley.
Heat the olive oil in a large skillet over medium-high heat. Cook the shrimp for 2 minutes a side, until pink and firm. Lift them out.
Lower the heat. Melt the butter with the garlic and chili flakes for 1 minute.
Add the lemon juice, the drained pasta and a splash of pasta water. Toss until glossy.
Stir in the shrimp and parsley.

Shrimp fried rice|30|pan|Asian|18
shrimp .25, rice .33, eggs 1, peas .33, carrot .5, green onion 1, soy sauce 1, sesame oil 1, canola oil 1
Rinse the rice, bring it to a boil with twice as much water, cover and cook on low for 18 minutes. Spread it on a plate to cool.
Dice the carrot small and slice the green onion. Beat the eggs.
Heat half of the canola oil in a large skillet over high heat. Cook the shrimp for 3 minutes, until pink and firm. Lift them out.
Scramble the eggs in the pan until set and move them to the same plate.
Add the rest of the oil and the carrot for 3 minutes, then the peas for 1 minute.
Add the rice and press it into the pan. Let it crisp for 2 minutes, then stir.
Return the shrimp and eggs. Season with the soy sauce, sesame oil and green onion.

Thai red curry shrimp|25|pan|Asian|6
shrimp .3, coconut milk .5, red curry paste 1, bell pepper .5, green beans .75, rice .33, lime .25, basil 4, canola oil .5
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Slice the bell pepper. Trim the green beans and cut them in half.
Heat the canola oil in a wide pan over medium heat. Stir the red curry paste in it for 1 minute.
Pour in the coconut milk and whisk until smooth. Bring it to a simmer.
Add the bell pepper and green beans and simmer for 6 minutes.
Add the shrimp and cook for 3 minutes, until pink and firm.
Stir in the lime juice, tear in the basil and serve over the rice.

Tuna pasta with olives|20|pan|Italian|5
tuna 1, pasta 3, crushed tomatoes .5, olives 1.5, garlic 1, parsley 1, olive oil 1
Cook the pasta in plenty of salted water as the box says.
Slice the garlic, halve the olives and chop the parsley.
Warm the olive oil and garlic in a skillet over medium heat for 1 minute.
Add the crushed tomatoes and olives. Simmer for 5 minutes.
Drain the tuna and stir it in gently, so it stays in flakes. Warm it for 2 minutes.
Drain the pasta, keeping a little of the water, and toss it with the sauce.
Finish with the parsley and black pepper.

Tuna melts|15|pan|American|6
tuna 1, bread 2, cheddar .25, mayonnaise 1.5, green onion 1, lemon .125, butter 1
Drain the tuna well and break it up with a fork.
Slice the green onion. Mix it with the tuna, mayonnaise, a squeeze of lemon and black pepper.
Butter one side of each slice of bread.
Lay half of the bread in a cold skillet, buttered side down. Add half of the cheddar, the tuna and the rest of the cheddar.
Close the sandwiches with the buttered side up.
Cook over medium-low heat for 3 minutes a side, until golden and melted.
Cut them in half and serve right away.

Salmon and potato tray|40|oven|American|12
salmon .35, potato 1.5, green beans 1, mustard 1, lemon .25, garlic 1, olive oil 1.5
Heat the oven to 425°F.
Slice the potatoes as thick as a pencil. Toss them on a sheet pan with two thirds of the olive oil and salt. Roast for 15 minutes.
Trim the green beans, toss them with the rest of the oil and add them to the pan.
Mix the mustard, chopped garlic and a squeeze of lemon. Spread it over the salmon and season with salt.
Turn the potatoes and lay the salmon on top.
Roast for 12 minutes, until the salmon flakes and reads 145°F.
Serve with the rest of the lemon in wedges.

Tomato baked eggs|25|pan|Mediterranean|8
eggs 2, crushed tomatoes .75, bell pepper .5, onion .25, garlic 1, cumin .5, paprika .5, feta 1, olive oil 1, pita 1
Slice the onion and bell pepper. Chop the garlic.
Heat the olive oil in a wide skillet over medium heat. Cook the onion and bell pepper for 7 minutes.
Stir in the garlic, cumin and paprika for 1 minute.
Add the crushed tomatoes and a pinch of salt. Simmer for 5 minutes, until thick.
Make a hollow for each egg with a spoon and crack the eggs in.
Cover and cook over low heat for 8 minutes, until the whites are set and the yolks are as firm as you like them.
Crumble the feta over the pan and serve with warm pita.

Spinach feta omelet|12|pan|Mediterranean
eggs 3, spinach 1, feta 1, green onion 1, butter .5, bread 1
Beat the eggs with a pinch of salt and black pepper. Slice the green onion.
Melt half of the butter in a nonstick skillet over medium heat. Wilt the spinach for 1 minute and lift it out.
Wipe the pan and melt the rest of the butter.
Pour in the eggs. Pull the edges to the middle as they set, for about 2 minutes.
Scatter the spinach, green onion and crumbled feta over one half.
Fold the omelet, cover for 1 minute and slide it out when the inside is set.
Serve with toasted bread.

Potato and pepper frittata|35|oven|Italian|12
eggs 2.5, potato 1, bell pepper .5, onion .25, mozzarella 1, olive oil 1, parsley 1
Heat the oven to 375°F.
Slice the potatoes thinly. Slice the onion and bell pepper.
Heat the olive oil in an ovenproof skillet over medium heat. Cook the potatoes for 10 minutes, turning them.
Add the onion and bell pepper for 6 minutes.
Beat the eggs with salt, black pepper and the chopped parsley. Pour them over the vegetables.
Tear the mozzarella over the top and bake for 12 minutes, until the middle no longer wobbles.
Let it stand for 5 minutes, then cut it into wedges.

Vegetable egg fried rice|30|pan|Asian|18
eggs 2, rice .33, peas .5, carrot .5, green onion 1, garlic 1, soy sauce 1, sesame oil 1, canola oil 1
Rinse the rice, bring it to a boil with twice as much water, cover and cook on low for 18 minutes. Spread it on a plate to cool.
Dice the carrot small. Slice the green onion and chop the garlic.
Beat the eggs with a pinch of salt.
Heat half of the canola oil in a large skillet over medium-high heat. Scramble the eggs until set and lift them out.
Add the rest of the oil, the carrot and the garlic for 3 minutes. Add the peas for 1 minute.
Add the rice, press it into the pan and let it crisp for 2 minutes.
Stir in the eggs, soy sauce, sesame oil and green onion.

Breakfast-for-dinner burritos|20|pan|Mexican|5
eggs 2, flour tortillas 1, black beans .25, cheddar .25, salsa .25, avocado .25, butter .5
Drain and rinse the black beans. Warm them in a small pan with a splash of water.
Beat the eggs with a pinch of salt.
Melt the butter in a nonstick skillet over medium-low heat. Stir the eggs slowly for 3 to 5 minutes, until softly set.
Halve the avocado, take out the pit and slice it.
Warm the flour tortillas in a dry pan so they fold without tearing.
Lay the cheddar, eggs, beans, avocado and half of the salsa in a line down the middle.
Fold in the sides, roll them up tightly and serve with the rest of the salsa.

Egg curry|30|pan|Indian|10
eggs 2, crushed tomatoes .5, coconut milk .25, onion .5, garlic 1, ginger 1, curry powder 1, rice .33, canola oil 1
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Boil the eggs for 9 minutes. Cool them in cold water, peel and halve them.
Dice the onion, and grate the garlic and ginger.
Heat the canola oil in a skillet over medium heat. Cook the onion for 6 minutes, until golden.
Add the garlic, ginger and curry powder for 1 minute.
Stir in the crushed tomatoes and coconut milk. Simmer for 10 minutes and season with salt.
Lay the eggs in the sauce for 2 minutes and serve over the rice.

Mushroom risotto|40|pan|Italian|20
rice .4, mushrooms 1.5, vegetable broth 2, onion .25, garlic 1, butter 1, parmesan 2, olive oil 1
Warm the vegetable broth in a small pot. Short-grain rice such as arborio works best here.
Slice the mushrooms. Dice the onion finely and chop the garlic.
Heat half of the olive oil in a wide pan over medium-high heat. Brown the mushrooms for 6 minutes and lift them out.
Add the rest of the oil and the onion for 4 minutes, then the garlic and rice for 1 minute.
Add a ladle of broth and stir until it is almost gone. Go on ladle by ladle for about 20 minutes, until the rice is creamy with a slight bite.
Take the pan off the heat. Beat in the butter and parmesan.
Fold in the mushrooms and season with salt and black pepper.

Margherita naan pizzas|20|oven|Italian|10
mozzarella 3, naan 1, crushed tomatoes .25, garlic .5, basil 4, olive oil .5, oregano .25
Heat the oven to 450°F with a sheet pan inside.
Mix the crushed tomatoes with the grated garlic, oregano, half of the olive oil and a pinch of salt.
Tear the mozzarella and pat it dry.
Spread the sauce over the naan and leave a rim. Scatter the mozzarella over it.
Slide the pizzas onto the hot pan. Bake for 10 minutes, until the cheese bubbles and the edges are crisp.
Tear the basil over the top and finish with the rest of the oil.

Gnocchi with tomato and mozzarella|25|pan|Italian|8
gnocchi 5, crushed tomatoes .5, mozzarella 2, spinach 1, garlic 1, basil 3, olive oil 1
Slice the garlic and tear the mozzarella into pieces.
Heat half of the olive oil in a wide skillet over medium heat. Fry the gnocchi for 6 minutes, until golden. Lift them out.
Add the rest of the oil and the garlic for 1 minute.
Stir in the crushed tomatoes, a splash of water and a pinch of salt. Simmer for 8 minutes.
Stir in the spinach until it wilts.
Return the gnocchi, scatter the mozzarella over them and cover for 2 minutes, until it melts.
Tear the basil over the pan.

Eggplant parmesan bake|55|oven|Italian|20
eggplant .75, crushed tomatoes .75, mozzarella 2.5, parmesan 2, panko .25, garlic 1, basil 3, olive oil 1.5
Heat the oven to 425°F.
Cut the eggplant into half-inch rounds. Brush them with two thirds of the olive oil and season with salt.
Roast the rounds on a sheet pan for 25 minutes, turning them once, until soft and brown.
Mix the crushed tomatoes with the grated garlic, torn basil and a pinch of salt.
Layer the sauce, eggplant and torn mozzarella in a baking dish. End with mozzarella.
Mix the panko, parmesan and the rest of the oil. Scatter it over the top.
Bake for 20 minutes, until bubbling. Let it stand for 5 minutes before you cut it.

Mac and cheese with broccoli|25|pan|American|5
pasta 3, cheddar .75, broccoli 1, milk .5, butter 1, flour 1, mustard .5
Cook the pasta in salted water as the box says. Add the broccoli, in small florets, for the last 3 minutes. Drain both.
Melt the butter in a pot over medium heat. Whisk in the flour and cook for 1 minute.
Pour in the milk slowly, whisking, so no lumps form.
Simmer for 5 minutes, stirring, until the sauce coats a spoon.
Take the pot off the heat. Stir in the mustard and the cheddar, a handful at a time, until smooth.
Fold in the pasta and broccoli.
Season with salt and black pepper and serve at once.

Black bean enchiladas|45|oven|Mexican|20
black beans .5, flour tortillas 2, crushed tomatoes .75, cheddar .5, corn .25, onion .25, garlic 1, chili powder 1, cumin .5, canola oil 1
Heat the oven to 400°F. Dice the onion and chop the garlic.
Heat the canola oil in a saucepan over medium heat. Cook the onion for 5 minutes, then the garlic, chili powder and cumin for 1 minute.
Stir in the crushed tomatoes and half a can of water. Simmer for 8 minutes and season with salt.
Drain the black beans and corn. Mix them with half of the cheddar and a few spoonfuls of the sauce.
Spread some sauce in a baking dish. Fill and roll the flour tortillas and lay them in, seam side down.
Pour the rest of the sauce over them and scatter the rest of the cheddar on top.
Bake for 20 minutes, until bubbling. Let them stand for 5 minutes.

Loaded nacho skillet|20|oven|Mexican|8
kidney beans .5, corn tortillas 3, cheddar .5, tomato .5, avocado .25, green onion 1, chili powder .5, canola oil 1
Heat the oven to 425°F.
Cut the corn tortillas into wedges. Toss them with the canola oil and a pinch of salt.
Spread them on a sheet pan and bake for 8 minutes, until crisp. Watch the last minute closely.
Drain the kidney beans and mash half of them with the chili powder and a splash of water.
Spoon the beans over the chips and scatter the cheddar on top. Bake for 4 more minutes, until it melts.
Dice the tomato and avocado, and slice the green onion.
Scatter them over the pan and serve right away.

Paneer spinach curry|35|pan|Indian|8
paneer 3.5, spinach 3, onion .5, garlic 1, ginger 1, garam masala 1, cumin .5, heavy cream .125, rice .33, canola oil 1
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Wilt the spinach in a large pan with a splash of water. Drain it, let it cool a little and chop it finely.
Cube the paneer. Brown it in half of the canola oil over medium-high heat for 4 minutes and lift it out.
Dice the onion and cook it in the rest of the oil for 6 minutes. Grate in the garlic and ginger.
Stir in the garam masala and cumin for 1 minute.
Add the spinach and a splash of water. Simmer for 8 minutes, then stir in the heavy cream.
Fold in the paneer, season with salt and serve over the rice.

Butter paneer|35|pan|Indian|12
paneer 3.5, crushed tomatoes .75, cashews 1, butter 1, garlic 1, ginger 1, garam masala 1, honey .5, heavy cream .125, naan 1
Soak the cashews in hot water for 10 minutes. Drain them and crush them to a paste.
Grate the garlic and ginger. Cube the paneer.
Melt the butter in a wide skillet over medium heat. Cook the garlic and ginger for 1 minute.
Stir in the garam masala, then the crushed tomatoes, cashew paste and half a can of water.
Simmer for 12 minutes, stirring now and then, until the sauce is thick.
Stir in the honey, heavy cream and a pinch of salt. Add the paneer and warm it for 3 minutes.
Heat the naan in a dry pan and serve it for scooping.

Grilled cheese and tomato soup|30|pan|American|12
cheddar .5, bread 2, crushed tomatoes 1, onion .25, garlic 1, butter 1.5, vegetable broth .75, heavy cream .125
Dice the onion and chop the garlic.
Melt a third of the butter in a pot over medium heat. Soften the onion for 5 minutes, then add the garlic for 1 minute.
Add the crushed tomatoes and vegetable broth. Simmer for 12 minutes.
Butter one side of each slice of bread with the rest of the butter.
Lay half of the bread in a skillet, buttered side down. Add the cheddar and close with the other slices.
Cook over medium-low heat for 3 minutes a side, until golden and melted.
Stir the heavy cream into the soup, season with salt and serve with the sandwiches.

Halved eggplant with yogurt|40|oven|Mediterranean|30
eggplant 1, yogurt .33, chickpeas .25, tahini 1, garlic .5, lemon .25, parsley 1, cumin .25, olive oil 1.5
Heat the oven to 425°F.
Halve the eggplant lengthwise and score the flesh in a grid. Brush it with the olive oil and season with salt.
Roast it cut side down on a sheet pan for 30 minutes, until it gives when pressed.
Drain the chickpeas, dry them, toss them with the cumin and add them to the pan for the last 15 minutes.
Mix the yogurt, tahini, grated garlic and lemon juice with a pinch of salt.
Chop the parsley.
Turn the eggplant over, spoon on the yogurt and scatter the chickpeas and parsley over it.

Greek salad with warm pita|15|pan|Mediterranean
feta 2.5, cucumber 1, tomato 1.5, bell pepper .5, onion .125, olives 2, oregano .5, lemon .25, olive oil 1.5, pita 1
Cut the tomatoes into wedges and season them with salt.
Slice the cucumber thickly and the bell pepper into rings. Slice the onion as thinly as you can.
Whisk the olive oil with the lemon juice and half of the oregano.
Toss the vegetables and olives in the dressing.
Warm the pita in a dry skillet over medium heat, 1 minute a side.
Lay the feta on the salad in thick slices, scatter the rest of the oregano over it and serve with the pita.

Chana masala|30|pan|Indian|15
chickpeas 1, crushed tomatoes .75, onion .5, garlic 1, ginger 1, garam masala 1, cumin .5, turmeric .25, rice .33, cilantro 1, canola oil 1
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Dice the onion finely, and grate the garlic and ginger.
Heat the canola oil in a wide pan over medium heat. Cook the onion for 7 minutes, until golden.
Stir in the garlic, ginger, garam masala, cumin and turmeric for 1 minute.
Drain the chickpeas. Add them with the crushed tomatoes and half a can of water.
Simmer for 15 minutes and crush a few chickpeas to thicken the sauce. Season with salt.
Chop the cilantro, scatter it over the top and serve with the rice.

Lentil dal with golden onions|25|pan|Indian|12
lentils 1, onion .5, tomato 1, garlic 2, ginger 1, turmeric .25, cumin .5, rice .33, lemon .25, canola oil 1
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Drain and rinse the lentils. Put them in a pot with the turmeric and enough water to cover.
Simmer for 12 minutes, mashing them now and then, until creamy.
Dice the onion and tomato. Slice the garlic and grate the ginger.
Heat the canola oil in a skillet over medium-high heat. Brown the onion for 6 minutes, then add the garlic, ginger and cumin for 1 minute.
Add the tomato and cook it down for 3 minutes.
Stir everything into the lentils. Season with salt and lemon juice and serve over the rice.

Cauliflower potato curry|40|pan|Indian|15
cauliflower 1.5, potato 1, peas .25, coconut milk .5, onion .5, garlic 1, ginger 1, curry powder 1.5, canola oil 1
Cut the cauliflower into small florets and the potatoes into half-inch cubes. Dice the onion.
Heat the canola oil in a wide pot over medium heat. Cook the onion for 6 minutes.
Grate in the garlic and ginger, add the curry powder and stir for 1 minute.
Add the potatoes and turn them in the spices. Pour in the coconut milk and half a can of water.
Cover and simmer for 8 minutes. Add the cauliflower and simmer for 15 more minutes, until a knife slides in.
Stir in the peas for the last 2 minutes.
Season with salt and let it stand for a few minutes.

Peanut noodles|20|pan|Asian
rice noodles 3, peanut butter 2, soy sauce 1, lime .5, brown sugar 1, garlic .5, carrot .5, cucumber .5, green onion 1, chili flakes .125
Cook the rice noodles as the pack says, often 6 to 8 minutes. Rinse them under cold water and drain them well.
Whisk the peanut butter, soy sauce, lime juice, brown sugar, grated garlic and chili flakes.
Loosen the sauce with warm water, a spoonful at a time, until it pours.
Cut the carrot and cucumber into matchsticks. Slice the green onion.
Toss the noodles with the sauce until every strand is coated.
Fold in the vegetables and scatter the green onion on top.

Sesame tofu stir-fry|30|pan|Asian|18
tofu 5, bok choy 1.5, mushrooms 1, garlic 1, ginger 1, soy sauce 1.5, sesame oil 1, sesame seeds .5, cornstarch 1.5, rice .33, canola oil 1
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Press the tofu between paper towels, cube it and toss it with two thirds of the cornstarch.
Slice the mushrooms and the bok choy. Keep the stems and leaves apart.
Heat the canola oil in a large skillet over medium-high heat. Crisp the tofu for 7 minutes and lift it out.
Stir-fry the mushrooms and bok choy stems for 4 minutes. Add the leaves, garlic and ginger, both grated, for 1 minute.
Mix the soy sauce, sesame oil, the rest of the cornstarch and a few spoonfuls of water. Pour it in and let it thicken.
Return the tofu, scatter the sesame seeds over it and serve over the rice.

Tofu coconut noodles|25|pan|Asian|8
tofu 4, rice noodles 2.5, coconut milk .5, spinach 1, ginger 1, garlic 1, curry powder 1, lime .5, soy sauce 1, canola oil 1
Press the tofu between paper towels for 5 minutes and cube it.
Cook the rice noodles as the pack says. Rinse and drain them.
Heat the canola oil in a pot over medium-high heat. Brown the tofu for 6 minutes and lift it out.
Grate the garlic and ginger into the pot, add the curry powder and stir for 1 minute.
Pour in the coconut milk, soy sauce and half a can of water. Simmer for 8 minutes.
Stir in the spinach until it wilts, then the lime juice.
Divide the noodles between bowls, ladle the soup over them and top with the tofu.

Black bean burgers|30|pan|American|10
black beans .75, burger buns 1, panko .25, onion .125, garlic .5, cumin .5, paprika .5, avocado .25, tomato .5, canola oil 1.5
Drain and rinse the black beans and dry them well on a towel. Wet beans make burgers that fall apart.
Mash them with a fork, leaving some pieces.
Grate the onion and garlic. Mix them in with the panko, cumin, paprika and a good pinch of salt.
Shape the mix into patties and let them firm up in the fridge for 10 minutes.
Heat the canola oil in a nonstick skillet over medium heat. Cook the patties for 5 minutes a side, until crusted.
Toast the burger buns. Slice the tomato and mash the avocado with a pinch of salt.
Spread the avocado on the buns and add the patties and tomato.

Burrito bowls|30|pan|Mexican|18
black beans .75, rice .33, corn .25, salsa .25, avocado .5, romaine lettuce 1, lime .5, cumin .5, cilantro 1, canola oil .5
Rinse the rice. Bring it to a boil with twice as much water, cover and cook on low for 18 minutes.
Drain the black beans and corn.
Heat the canola oil in a skillet over medium heat. Stir the cumin in it for 30 seconds.
Add the beans, corn and a splash of water. Simmer for 5 minutes and season with salt.
Chop the cilantro. Fold it into the rice with half of the lime juice.
Shred the romaine lettuce. Halve the avocado, take out the pit and slice it.
Build the bowls with rice, beans, lettuce, salsa and avocado, and squeeze the rest of the lime over them.

Sweet potato black bean tacos|35|oven|Mexican|25
sweet potato 1, black beans .5, corn tortillas 3, cabbage .5, lime .5, chili powder 1, cumin .5, cilantro 1, canola oil 1
Heat the oven to 425°F.
Peel the sweet potato and cut it into half-inch cubes. Toss it on a sheet pan with the canola oil, chili powder, cumin and salt.
Roast for 25 minutes, turning it halfway through, until brown and soft.
Drain the black beans and add them to the pan for the last 5 minutes.
Slice the cabbage thinly and rub it with half of the lime juice and a pinch of salt.
Warm the corn tortillas in a dry pan or for a minute in the oven. Chop the cilantro.
Fill the tortillas and top with the cabbage, cilantro and the rest of the lime.

Pasta with white beans and kale|25|pan|Italian|4
white beans .5, pasta 2.5, kale 2, garlic 2, lemon .5, chili flakes .125, olive oil 1.5
Cook the pasta in plenty of salted water as the box says.
Strip the kale from its stems and chop the leaves. Drop them into the pasta for the last 3 minutes.
Slice the garlic. Drain and rinse the white beans.
Warm the olive oil, garlic and chili flakes in a wide skillet over medium heat for 2 minutes.
Add the beans and crush about half of them with a spoon. Cook for 4 minutes.
Scoop out a cup of the pasta water and drain the pasta and kale.
Toss everything in the skillet with the lemon juice and enough of the water to make it creamy. Season with salt.

Butternut squash soup|40|pan|American|20
butternut squash 2, onion .5, carrot .5, garlic 1, coconut milk .25, vegetable broth 1.25, curry powder .5, olive oil 1, bread 1
Peel the butternut squash, scrape out the seeds and cut it into one-inch cubes. Dice the onion and carrot.
Heat the olive oil in a pot over medium heat. Soften the onion and carrot for 6 minutes.
Stir in the chopped garlic and curry powder for 1 minute.
Add the squash and vegetable broth. Cover and simmer for 20 minutes, until very soft.
Mash the soup in the pot, or blend it in batches once it has cooled a little. Hot soup can push the lid off.
Stir in the coconut milk and warm the soup through. Season with salt.
Toast the bread and serve it on the side.

Vegetable minestrone|40|pan|Italian|15
white beans .5, pasta 1, carrot .5, zucchini .5, onion .25, crushed tomatoes .5, garlic 1, vegetable broth 1.5, spinach 1, oregano .5, olive oil 1
Dice the onion, carrot and zucchini. Chop the garlic.
Heat the olive oil in a large pot over medium heat. Soften the onion and carrot for 6 minutes.
Add the zucchini, garlic and oregano for 3 minutes.
Pour in the crushed tomatoes and vegetable broth. Simmer for 15 minutes.
Drain the white beans. Add them with a small pasta shape and cook as long as the box says.
Stir in the spinach until it wilts.
Season with salt and black pepper. Add water if it thickens as it stands.

Mushroom bean stroganoff|30|pan|American|8
mushrooms 2, white beans .5, egg noodles 2.5, onion .5, garlic 1, sour cream 3, paprika .5, flour .5, vegetable broth .5, butter 1
Cook the egg noodles in salted water as the bag says, and drain them.
Slice the mushrooms and onion. Chop the garlic.
Melt the butter in a wide skillet over medium-high heat. Brown the mushrooms for 8 minutes.
Add the onion and cook for 5 minutes, then the garlic and paprika for 1 minute.
Stir in the flour, then the vegetable broth, slowly. Drain the white beans and add them. Simmer for 4 minutes.
Take the pan off the heat and stir in the sour cream, so it doesn’t split.
Season with salt and plenty of black pepper and serve over the noodles.

Chicken Caesar-style wraps|20|pan|American|10
chicken breast .33, flour tortillas 1, romaine lettuce 1.5, parmesan 1.5, mayonnaise 1.5, lemon .25, garlic .5, mustard .5, olive oil .5
Slice the chicken into strips and season with salt and black pepper.
Heat the olive oil in a skillet over medium-high heat. Cook the chicken for 10 minutes, turning, until it reaches 165°F.
Whisk the mayonnaise, mustard, grated garlic, lemon juice and half of the parmesan. Thin it with a little water.
Chop the romaine lettuce and toss it with the dressing.
Warm the flour tortillas in a dry pan for 20 seconds, so they roll without cracking.
Lay the lettuce, chicken and the rest of the parmesan in the middle. Fold in the sides and roll tightly.
Cut the wraps in half and serve.

Microwave chickpea curry|15|microwave|Indian|6
chickpeas .75, coconut milk .33, crushed tomatoes .33, spinach 1, curry powder 1, garlic .5, naan 1, lime .25
Drain and rinse the chickpeas. Grate the garlic.
Stir the coconut milk, crushed tomatoes, curry powder, garlic and a pinch of salt in a deep microwave-safe bowl.
Add the chickpeas. Cover loosely, as the sauce spits.
Microwave for 6 minutes, stirring halfway through. It should steam all the way through.
Stir in the spinach, cover and leave it for 2 minutes to wilt.
Warm the naan for 20 seconds.
Squeeze the lime into the curry and scoop it up with the naan.

Microwave egg and bean mug|8|microwave|Mexican
eggs 2, black beans .25, cheddar .25, salsa .125, green onion 1, corn tortillas 1
Drain and rinse the black beans. Slice the green onion.
Beat the eggs with a spoonful of water and a pinch of salt in a large microwave-safe mug, one mug for each person.
Stir in the beans and half of the cheddar.
Microwave each mug for 1 minute, stir, then for 45 seconds more, until the eggs are set all the way through.
Let the mug stand for a minute. It keeps cooking, and it is hot.
Top with the salsa, green onion and the rest of the cheddar.
Warm the corn tortillas for 15 seconds and serve them alongside.

Smashed chickpea sandwiches|12|bowl|American
chickpeas .5, bread 2, cucumber .25, carrot .5, lemon .25, tahini 1, mustard .5, parsley 1
Drain and rinse the chickpeas.
Mash them with a fork or potato masher, leaving some pieces.
Stir in the tahini, mustard, a squeeze of lemon, salt and black pepper.
Grate the carrot and chop the parsley. Fold both in.
Slice the cucumber thinly.
Spread the chickpeas on half of the bread, lay the cucumber on top and close the sandwiches.
Press them lightly and cut them in half.

Shrimp avocado salad|15|pan|American|4
shrimp .3, avocado .5, romaine lettuce 2, cherry tomatoes .75, corn .25, lime .5, chili powder .25, olive oil 1
Peel the shrimp if needed and pat them dry. Toss them with the chili powder and salt.
Heat a third of the olive oil in a skillet over medium-high heat. Cook the shrimp for 2 minutes a side, until pink and firm.
Whisk the juice of the lime with the rest of the oil and a pinch of salt.
Chop the romaine lettuce, halve the cherry tomatoes and drain the corn.
Halve the avocado, take out the pit and slice it.
Toss the lettuce, tomatoes and corn with the dressing.
Lay the warm shrimp and the avocado on top.
`;
const RECIPES = BOOK.trim().split(/\n\n+/).map((text, id) => {
  const [head, foods, ...steps] = text.split('\n'), [name, minutes, gear, from, timer] = head.split('|');
  const items = foods.split(', ').map((f) => /^(.+) ([\d.]+)$/.exec(f)).map(([, food, amount]) => ({ name: food, amount: +amount }));
  return { id, name, minutes: +minutes, gear, from, items, foods: items.map((x) => x.name), main: main(items[0].name), steps, timer: +timer || undefined };
});

module.exports = { AISLES, FOOD, RECIPES, main };
