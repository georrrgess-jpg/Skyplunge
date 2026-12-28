'use strict';
// Turns simple words into a composed scene, without asking a model:
// "a fox in the snow at sunset" becomes a script for scene.js. Subjects sit on
// the thirds, near things frame the far ones, and the light fits the hour.
const { random, timeOf } = require('./pic');
const C = require('./colour');
const { PLACED, ALIASES } = require('./scene');
const { CREATURES, CURL, SLEEP, FEET } = require('./creatures');
const { card } = require('./cards');
const { extent, SEAT, MOUNT } = require('./people');
const { interior } = require('./rooms');
const { KIND, column, ROLES, COATS, of: from } = require('./kinds');

const NUMBERS = { a: 1, an: 1, one: 1, the: 1, my: 1, two: 2, couple: 2, pair: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, few: 3, some: 3, several: 4, many: 7, family: 4, group: 5, flock: 7, herd: 5, bunch: 5, lots: 8, field: 14 };
const SEA = new Set(['fish', 'whale', 'octopus', 'turtle', 'seaturtle', 'crab', 'shark', 'dolphin', 'seahorse', 'jellyfish', 'starfish', 'submarine', 'mermaid']);
const AIR = new Set(['bird', 'butterfly', 'bee', 'bat', 'balloon', 'heart', 'star', 'eagle', 'dragonfly', 'airplane', 'helicopter', 'ufo', 'kite', 'partyballoon']);
const SPACE = new Set(['rocket', 'planet', 'earth']);
const AFLOAT = new Set(['boat', 'ship']);
const SWIMMERS = new Set(['whale', 'shark', 'dolphin', 'fish']);
// What stands on nothing: it is shown before a plain wall.
const HUNG = new Set(['heart', 'star', 'icecream', 'diamond', 'key', 'leaf', 'feather', 'sword']);
const PLANTS = new Set(['tree', 'oak', 'blossom', 'autumn', 'pine', 'fir', 'snowpine', 'palm', 'birch', 'bush', 'cactus', 'flower', 'daisy', 'sunflower', 'tulip', 'rose', 'mushroom', 'lavender', 'grass']);
const FLOWERY = new Set(['flower', 'daisy', 'sunflower', 'tulip', 'rose', 'lavender']);
const TREEISH = new Set(['tree', 'oak', 'blossom', 'autumn', 'birch', 'palm', 'pine', 'fir', 'snowpine']);
const BUILT = new Set(['house', 'hauntedhouse', 'cabin', 'castle', 'lighthouse', 'windmill', 'bridge', 'stonebridge', 'tent', 'church', 'skyscraper', 'barn', 'pyramid', 'eiffeltower', 'igloo', 'volcano', 'waterfall']);
const STILL = new Set([...from('still'), 'cup', 'cake', 'gift', 'crown', 'apple', 'book', 'guitar', 'heart', 'star', 'robot', 'vase', 'bowl', 'pizza', 'bicycle', 'spider']);
// How tall things look best beside each other, in percent of the picture's height.
const SIZE = { ...column('size'), vase: 60, bowl: 48, horse: 50, unicorn: 50, mouse: 26, bee: 24, snail: 26, butterfly: 34, bird: 30, crab: 28, rabbit: 36, duck: 32, cat: 44, dog: 44, fox: 46, pig: 44, bear: 54, elephant: 56, dinosaur: 58, whale: 44, person: 62, house: 46, cabin: 42, castle: 60, lighthouse: 64, windmill: 58, rocket: 54, car: 38, boat: 42, ship: 42, tree: 62, oak: 62, palm: 62, blossom: 62, autumn: 62, pine: 62, balloon: 52, flower: 52, rose: 60, sunflower: 66, tulip: 52, portrait: 84, daisy: 50, mushroom: 40, cup: 44, cake: 56, gift: 46, crown: 40, robot: 60, snowman: 56, planet: 52, earth: 54, campfire: 32, bench: 26, pumpkin: 34, heart: 56, star: 56, guitar: 66, apple: 46, christmastree: 78, bicycle: 56, pizza: 66, frog: 46, spider: 50, bat: 34, hauntedhouse: 66, lavender: 50, ghost: 50, umbrella: 50, fence: 34 };
// How tall they are in life, in metres. Beside the thing a picture is about, a small thing stays small and a large one stands further off.
const METRES = { ...column('metres'), bee: 0.1, butterfly: 0.12, snail: 0.08, spider: 0.1, mouse: 0.1, frog: 0.13, bird: 0.2, bat: 0.25, crab: 0.2, fish: 0.25, rabbit: 0.4, duck: 0.35, owl: 0.4, cat: 0.42, turtle: 0.4, octopus: 0.6, penguin: 0.6, koala: 0.6, fox: 0.6, dog: 0.6, monkey: 0.7, wolf: 0.8, pig: 0.8, panda: 1.2, lion: 1.2, tiger: 1.2, bear: 1.6, cow: 1.6, person: 1.7, portrait: 1.7, horse: 1.9, unicorn: 1.9, elephant: 3, dinosaur: 5, whale: 5,
  flower: 0.35, daisy: 0.3, tulip: 0.35, rose: 0.4, lavender: 0.45, sunflower: 1.2, mushroom: 0.12, bush: 1, cactus: 2, tree: 7, oak: 8, blossom: 6, autumn: 7, birch: 8, palm: 7, pine: 9, fir: 9, snowpine: 9, christmastree: 4,
  cup: 0.12, apple: 0.1, bowl: 0.18, vase: 0.35, cake: 0.25, pizza: 0.3, gift: 0.25, crown: 0.2, pumpkin: 0.35, heart: 0.3, star: 0.3, lantern: 3, guitar: 1, umbrella: 1, bicycle: 1, bench: 0.9, fence: 1.1, rock: 0.8, campfire: 0.6, robot: 1.6, ghost: 1.6, snowman: 1.7, tent: 1.8, car: 1.5, boat: 6, ship: 14, house: 7, cabin: 5, hauntedhouse: 10, bridge: 12, windmill: 16, balloon: 18, castle: 25, lighthouse: 25, rocket: 30, planet: 60, earth: 60 };
// Young ones and those that go by a name of their own.
const NAMED = { kitten: 0.2, kitty: 0.35, puppy: 0.3, cub: 0.6, teddy: 0.35, teddybear: 0.35, foal: 1.1, pony: 1.3, chick: 0.1, duckling: 0.12, piglet: 0.35, goldfish: 0.1, lamb: 0.45, fawn: 0.7, boy: 1.2, girl: 1.2, child: 1.1, kid: 1.1 };
// A word for size belongs to the thing that it stands with.
const SCALE = { tiny: 0.4, little: 0.65, small: 0.65, big: 1.6, large: 1.6, huge: 2.6, giant: 4 };
const small = (f) => STILL.has(f.name) && metres(f) < 0.8 && f.n < 4 && !['table', 'coffeetable', 'nightstand', 'bathtub'].includes(f.name); // what one puts on a table
const metres = (f) => (NAMED[f.as] || METRES[f.name] || 1) * (f.baby ? 0.5 : 1);
const life = (f) => metres(f) * (f.scale || 1);
/** How large one thing is drawn beside another: as in life as long as both can be seen well, beyond that less and less, but never the other way round. */
function against(f, main) {
  const r = life(f) / life(main), taller = r > 3.2 ? 2.39 * (r / 3.2) ** 0.12 : r > 0.15 ? r ** 0.75 : 0.241 * (r / 0.15) ** 0.12;
  return (taller * tall(main)) / tall(f);
}
// How high a drawing really comes for its size: a car stays low, a castle has flags on top.
const HIGH = { ...column('high'), car: 0.68, bench: 0.6, fence: 0.58, rock: 0.48, bush: 0.64, tent: 0.66, cup: 0.67, snail: 0.72, turtle: 0.7, bee: 0.75, castle: 1.3, hauntedhouse: 1.27, windmill: 1.25, rabbit: 1.3, unicorn: 1.2, horse: 1.12, snowman: 1.1, christmastree: 1.07, house: 1.05, cabin: 1.05, robot: 1.1, lion: 1.1, vase: 1.12, campfire: 1.12, whale: 1.1, fox: 1.05, wolf: 1.05, balloon: 1.05 };
const high = (name) => HIGH[name] || 1;
// Somebody on a horse or under an umbrella is as high and as wide as the two together.
const tall = (f) => (f.does ? extent(f.does)[0] : high(f.name)), broad = (f, or) => (f.does ? extent(f.does)[1] : WIDE[f.name] || or);
const SHINE = { earth: 0.16, planet: 0.06, star: 0.12, christmastree: 0.07, rocket: 0.05, campfire: 0.4, robot: 0.09 }, FLAME = { campfire: 0.45, rocket: 0.34, branch: 0.29, boat: 0.09, ship: 0.09 }; // the glow around it, and what hangs below its foot
// How wide they are for their height, where that is not about the same as most.
const WIDE = { ...column('wide'), duck: 1.15, horse: 1.15, unicorn: 1.15, elephant: 1.2, dinosaur: 1.46, whale: 1.8, turtle: 1.4, crab: 1.15, frog: 1.25, spider: 1.4, bat: 1.45, fish: 1.3, octopus: 1, snail: 1.15, butterfly: 1.25, person: 0.4, penguin: 0.8, owl: 0.65, car: 1.7, planet: 1.6, tent: 1.4, bird: 1.2, bush: 1.2, crown: 1.3, cake: 1.15, bicycle: 1.7, boat: 1, ship: 1, bridge: 2.6, bench: 1.05, fence: 2.2, castle: 1.15, house: 1.25, hauntedhouse: 1.1, cabin: 1.25, lighthouse: 0.5, flower: 0.5, daisy: 0.5, tulip: 0.45, rose: 0.45, sunflower: 0.55, lavender: 0.6, palm: 0.9, cactus: 0.6, rocket: 0.45, guitar: 0.7, robot: 0.7, vase: 0.6, lantern: 0.3, balloon: 0.75, cup: 1.1 };
// What an animal can sit on: how far up its seat is, and how large it and the animal are drawn.
const SEATS = { fence: [0.52, 42, 36], bench: [0.24, 40, 36], rock: [0.46, 28, 38], pumpkin: [0.68, 44, 34], mushroom: [0.86, 52, 24], branch: [0, 44, 32], roof: [0, 36, 34], table: [0.7, 56, 32], sofa: [0.32, 62, 34], chair: [0.46, 66, 34] };
const SITTERS = new Set([...CURL, 'squirrel', 'chicken', 'rooster', 'frog', 'owl', 'bird', 'duck', 'snail']);

// Words that carry no picture of their own. A pose, an age or a mood does: those are dealt with below or count as missed.
const PLAIN = new Set('a an the his her their my our your some any of with and in on at by near next to under over above beside behind between into from is are it that this there very really nice pretty beautiful lovely cool cute little small tiny big large huge giant simple quick happy funny friendly good great image picture drawing painting sketch illustration scene landscape view one two three four five six seven eight nine ten couple pair few several many lots bunch group family flock herd up down out looking me us please bob just little bright colourful colorful warm calm peaceful quiet cosy cozy smiling cheerful sweet elegant shiny gentle front'.split(' '));

// [words, what the place is made of]. `front` is where feet go.
const PLACES = [
  [/\bon the moon\b/, 'moon'],
  [/\b(?:under ?water|under the sea|under the ocean|ocean floor|coral reef|reef|deep sea|aquarium)\b/, 'reef'],
  [/\b(?:outer space|space|galaxy|cosmos|universe|nebula|milky way)\b/, 'space'],
  [/\b(?:beach|shore|seaside|coast|tropical island|island)\b/, 'beach'],
  [/\b(?:mountains?|alps|peaks?|summit)\b/, 'mountains'],
  [/\b(?:lake|pond)\b/, 'lake'],
  [/\b(?:sea|ocean|waves?|sailing|harbou?r)\b/, 'sea'],
  [/\b(?:forest|woods?|jungle|woodland)\b/, 'forest'],
  [/\b(?:streets?|avenue|boulevard|alley(?:way)?)\b/, 'street'],
  [/\b(?:city|town|skyline|rooftops?|downtown|skyscrapers?)\b/, 'city'],
  [/\b(?:savannah?|safari|desert|dunes?|sahara)\b/, 'desert'],
  [/\b(?:garden|meadow|flower field|field of flowers|spring)\b/, 'meadow'],
  [/\b(?:hills?|countryside|field|farm|valley|park|grass|prairie|nature|outside|outdoors)\b/, 'hills'],
  [/\b(?:snow|snowy|winter|ice|icy|arctic|antarctica?|north pole)\b/, 'snow'],
];
const TIMES = [
  [/\b(?:sunset|sundown|golden hour|evening)\b/, 'sunset'], [/\b(?:sunrise|dawn|morning)\b/, 'dawn'], [/\b(?:dusk|twilight)\b/, 'dusk'],
  [/\b(?:night|midnight|moonlight|moonlit|moon|starry|stars|aurora|northern lights)\b/, 'night'],
  [/\b(?:storm|stormy|thunderstorm|rain|rainy|raining)\b/, 'storm'], [/\b(?:fog|foggy|mist|misty|overcast|cloudy)\b/, 'overcast'],
  [/\b(?:snow|snowy|snowing|winter)\b/, 'winter'], [/\b(?:day|daytime|sunny|noon|summer|spring)\b/, 'day'],
];
const AUTUMN = /\b(?:autumn|fall|october)\b/;
// Where the words about one thing end and those about the next begin.
const BETWEEN = new Set(['and', 'with', 'in', 'on', 'under', 'by', 'at', 'near', 'over', 'to', 'behind', 'beside', 'above', 'between', 'from']);

const alive = (name) => !!CREATURES[name] || name === 'person' || ROLES.has(name);

/** The things a sentence names, with their number and colour. */
function subjects(t) {
  const words = t.split(/\s+/), found = [], used = new Set(), sized = new Set();
  for (let i = 0; i < words.length; i++) {
    const two = words[i] + (words[i + 1] || ''), pick = (w) => {
      for (const v of [w, w.replace(/ies$/, 'y'), w.replace(/(?:ves)$/, 'f'), w.replace(/es$/, ''), w.replace(/s$/, ''), { mice: 'mouse', wolves: 'wolf', foxes: 'fox', men: 'man', women: 'woman', children: 'child', geese: 'duck' }[w]]) {
        const known = v && (PLACED.has(v) ? v : Object.hasOwn(ALIASES, v) && PLACED.has(ALIASES[v]) ? ALIASES[v] : null);
        if (known) return { name: known, as: v };
      }
      return null;
    };
    let hit = words[i + 1] && pick(two), span = 2;
    if (!hit) [hit, span] = [pick(words[i]), 1];
    if (!hit || ['world', 'home', 'fire', 'cherry', 'lily'].includes(words[i]) || (hit.name === 'autumn' && !/maple/.test(words[i])) || (hit.name === 'star' && words[i] === 'stars') || (hit.name === 'lantern' && !/lantern|lamp|light/.test(words[i]))) continue;
    // "A pirate ship", "a santa hat", "a chicken sandwich": the first word only says what kind of thing it is.
    const next = words[i + span];
    if (next && KIND[hit.name] && (pick(next) || /^(?:hat|costume|outfit|suit|print|flag|mask|toy|shaped|style|themed)$/.test(next))) continue;
    // Numbers and colours stand before the thing: "two small red birds".
    let n = 0, colour = null, scale = 1, of = false; // "a big group of cats": the group is big
    for (let k = i - 1; k >= Math.max(0, i - 5); k--) {
      if (found.some((f) => f.at === k) || BETWEEN.has(words[k])) break;
      const c = C.read(words[k]);
      of ||= words[k] === 'of';
      if (SCALE[words[k]] && !of) (scale *= SCALE[words[k]]), sized.add(k);
      if (c && !colour && !/^(?:dress|shirt|coat|jacket|sweater|jumper|hat|hair|beard|t)$/.test(words[k + 1]) && !['rose', 'sky', 'sea', 'gold'].includes(words[k])) [colour] = [c], used.add(k);
      else if (NUMBERS[words[k]]) n = Math.max(n, NUMBERS[words[k]]);
      else if (/^\d+$/.test(words[k])) n = Number(words[k]);
    }
    // An age belongs to the thing right behind it, and only people can be shown old.
    const human = hit.name === 'person' || hit.name === 'portrait' || ROLES.has(hit.name), age = [i - 1, i - 2].find((k) => ['old', 'elderly', 'young', 'baby'].includes(words[k]));
    const old = human && !ROLES.has(hit.name) && /old|elderly/.test(words[age]), fits = old || (ROLES.has(hit.name) && /old|elderly/.test(words[age])) || (words[age] === 'young' && (human || CREATURES[hit.name])) || (words[age] === 'baby' && CREATURES[hit.name]);
    if (fits) used.add(age);
    const plural = words[i + span - 1] !== hit.as && /s$|mice|men|geese|ren$/.test(words[i + span - 1]);
    found.push({ name: hit.name, as: hit.as, n: Math.min(12, n > 1 ? n : plural ? 3 : 1), many: plural && !(n > 1), old, baby: words[age] === 'baby', scale: Math.max(0.3, Math.min(5, scale)), colour, at: i, end: i + span - 1 });
    for (let k = i; k < i + span; k++) used.add(k);
    i += span - 1;
  }
  // "A mouse that is tiny next to an elephant": the word stands behind its thing.
  words.forEach((w, i) => {
    const f = SCALE[w] && !sized.has(i) && (!words[i + 1] || BETWEEN.has(words[i + 1]) || words[i + 1] === 'next') && found.findLast((o) => o.end < i);
    if (f) f.scale *= SCALE[w];
  });
  // "A cup of coffee" is one cup, "a portrait of a woman" one face, and "a portrait of a cat" has nobody else in it.
  for (let i = found.length - 1; i > 0; i--) {
    const [a, b] = [found[i - 1], found[i]];
    if (words[a.at + 1] !== 'of' || b.at > a.at + 4) continue;
    if (a.name === 'portrait' && b.name === 'person') (a.as = b.as), (a.old ||= b.old), (a.words = b.words);
    else if (a.name === 'portrait') { found.splice(i - 1, 1); continue; }
    else if (a.name === 'vase' || a.name === 'bowl') ; // what is in it is drawn with it
    else if (a.name !== b.name) continue;
    found.splice(i, 1);
  }
  return { found, used };
}

/** What stands alone on the screen has no frame to walk out of: if something would be cut off, all of it is drawn smaller. */
function uncut(items, ratio, top) {
  const read = (s) => { const m = /^(\w+) (-?[\d.]+) (-?[\d.]+) ([\d.]+)(.*)$/s.exec(s); return m && !/^(?:text|scatter)$/.test(m[1]) ? { name: m[1], x: +m[2], y: +m[3], size: +m[4], rest: m[5], does: /\b(riding|sitting|holding|playing|kicking|running|dancing|jumping)(?::(\w+))?/.exec(m[5])?.slice(1) } : null; };
  const all = items.map(read), some = all.filter(Boolean);
  if (!some.length) return items;
  const least = (fn) => Math.min(...some.map(fn)), wide = (i) => (i.size * (broad(i, 0.85) / 2 + (SHINE[i.name] || 0))) / ratio;
  const l = least((i) => i.x - wide(i)), r = -least((i) => -i.x - wide(i)), t = least((i) => i.y - i.size * (tall(i) + (SHINE[i.name] || 0))), b = -least((i) => -i.y - i.size * (FLAME[i.name] || SHINE[i.name] || 0));
  if (l >= 3 && r <= 97 && t >= top && b <= 96) return items;
  const k = Math.min(1, 94 / (r - l), (94 - top) / (b - t)), to = (v) => Math.round(v * 10) / 10;
  return items.map((s, n) => { const i = all[n]; return i ? `${i.name} ${to(50 + (i.x - (l + r) / 2) * k)} ${to(94 - (b - i.y) * k)} ${to(i.size * k)}${i.rest}` : s; });
}

/** "A giant cat next to a house" and "a tiny bear beside a dog" mean what they say, however large a house or a bear is. */
function believe(found) {
  for (const f of found) for (const o of found) {
    if (f === o || f.scale === o.scale) continue;
    const r = life(f) / life(o), animal = alive(f.name), plain = o.scale === 1;
    if ((f.scale > 1 && o.scale < 1 && r < 1.4) || (animal && plain && f.scale >= 4 && r < 1.8 && life(o) < 12)) f.scale *= (plain ? 1.8 : 1.4) / r;
    if (animal && plain && f.scale <= 0.4 && r > 0.55 && r < 4 && CREATURES[o.name]) f.scale *= 0.55 / r;
  }
}

/** What a person wears and looks like: "with a long white beard and glasses". @returns words for the scene */
function looks(take, text) {
  const out = [], re = /\b(?:(?:with|and|wearing|has|in) )*(?:an? |his |her |the )?((?:(?:long|short|curly|white|grey|gray|black|brown|blond|blonde|red|ginger|bushy|big|round) )*)(beard|glasses|spectacles|hat|hair)\b/;
  for (let m, rest = text; (m = re.exec(rest)); rest = rest.replace(m[0], ' ')) {
    const words = m[1].split(' ').filter(Boolean), shade = words.find((w) => C.read(w));
    // The colour of a hat or of glasses is not something we can show.
    if (shade && /hat|glasses|spectacles/.test(m[2])) continue;
    take(new RegExp(`\\b${m[0].trim()}\\b`));
    if (m[2] !== 'hair') out.push(m[2] === 'spectacles' ? 'glasses' : m[2]);
    else out.push(...words.filter((w) => ['long', 'short', 'curly'].includes(w)));
    if (shade) out.push(`${shade} hair`);
  }
  return out;
}

/**
 * What people do in it, and with what: "a girl riding a horse", "a man on a bench", "a boy holding a balloon".
 * Whoever does something with a thing is drawn as one with it. @returns the things that are left
 */
function doings(found, words, take) {
  const gone = new Set(), ME = "(?:(?:is|a|an|the|his|her|their|my|and|some|(?:bunch|bouquet|lots) of|big|small|little|\\w*(?:red|blue|green|yellow|pink|purple|orange|white|black|brown|gold|golden|grey|gray)) )*";
  for (const f of found) {
    const role = ROLES.has(f.name) && f.name !== 'mermaid', body = f.name === 'person';
    if (f.name === 'footballer') { const b = found.find((o) => o.name === 'ball'); if (b) gone.add(b); take(/\b(?:kicking|playing|running|scoring|a goal)\b/); continue; }
    if (!body && !role) continue;
    const g = found.find((o) => o.at > f.at && !gone.has(o) && !(o.name === 'person' || ROLES.has(o.name))), said = g ? `${words.slice(f.end + 1, g.at).join(' ')} ` : '', is = (re) => new RegExp(`^(?:.* )?(?:${re}) ${ME}$`).test(said);
    const does = (how, what, re) => { f.does = [how, what]; if (what && g) { f.thing = g.colour; gone.add(g); } take(re); };
    if (body && g && (g.as === 'bouquet' || (FLOWERY.has(g.name) && (g.many || g.n > 1))) && is('holding|holds|carrying|with')) { does('holding', 'posy', /\b(?:holding|holds|carrying)\b/); continue; }
    if (g && g.n === 1) {
      if (Object.hasOwn(MOUNT, g.name) && is('riding|rides|ride|on|on top of|sitting on|driving') && (body || !/cycle/.test(g.name))) { does('riding', g.name, /\b(?:riding|rides?|sitting|driving)\b/); continue; }
      if (body && Object.hasOwn(SEAT, g.name) && is('on|in|sits on|sitting (?:down )?(?:on|in)')) {
        does('sitting', g.name, /\b(?:sitting|sits|sat|resting|relaxing)(?: down)?\b/);
        // Two share it: "a couple on a bench", "two girls on a sofa".
        const friend = found.find((o) => o !== f && o.name === 'person' && !o.does && o.at > f.at && o.at < g.at && o.n === 1);
        if (['bench', 'sofa'].includes(g.name) && (friend || f.n === 2)) { f.mate = friend || { ...f, does: null }; f.n = 1; if (friend) gone.add(friend); }
        continue;
      }
      if (body && g.name === 'guitar' && is('playing|plays|with|holding')) { does('playing', 'guitar', /\b(?:playing|plays|holding)\b/); continue; }
      if (body && g.name === 'ball' && is('playing|plays|kicking|playing with|with') && f.n === 1) { does('kicking', '', /\b(?:playing|plays|kicking)\b/); gone.add(g); continue; }
      const carried = metres(g) < 0.7 || ['balloon', 'umbrella', 'kite'].includes(g.name);
      if (body && carried && !BUILT.has(g.name) && (is('holding|holds|carrying|hugging|cuddling|reading|eating|drinking|flying|giving') || (/^(?:balloon|umbrella|flower|rose|tulip|sunflower|kite|gift)$/.test(g.name) && is('with|under')))) { does('holding', g.name, /\b(?:holding|holds|carrying|hugging|cuddling|reading|eating|drinking|flying|giving)\b/); continue; }
    }
    if (!body) continue;
    // Without a thing: what they do with their arms and legs alone.
    const next = found.find((o) => o.at > f.at && alive(o.name)), own = `${words.slice(f.end + 1, next && !/^(?:and|a|an|the|\s)*$/.test(words.slice(f.end + 1, next.at).join(' ')) && next.name === 'person' ? next.at : words.length).join(' ')} `;
    for (const [how, re] of [['running', /\b(?:running|jogging)\b/], ['jumping', /\b(?:jumping|leaping)\b/], ['dancing', /\bdancing\b/], ['walking', /\b(?:walking|strolling|hiking)\b/], ['sitting', /\bsitting(?: down)?\b/], ['running', /\bplaying\b/]]) if (re.test(own)) { f.does = [how]; take(re); break; }
    if (!f.does && /\b(?:waving|waves)\b/.test(own)) (f.waves = true), take(/\b(?:waving|waves)\b/);
  }
  // "A man walking his dog": the dog walks as well.
  for (const f of found) if (f.does?.[0] === 'walking') for (const o of found) if (FEET.has(o.name)) o.pose = 'walking';
  return found.filter((f) => !gone.has(f));
}

/**
 * Puts the things of a picture in their places. What it is about stands in
 * front, near the middle, and everything is as large beside it as it is in life:
 * what towers over it stands behind it, and may leave the picture on the far side.
 * @returns [{ f, x, y, size, behind }]
 */
function layOut(found, { front, ratio, floating, fixed, bare, aloft, shore, rnd, sunside }) {
  const [main, ...rest] = found, near = (v, d) => v + (rnd() - 0.5) * 2 * d;
  const wide = (f, size) => (size * broad(f, 0.85)) / ratio;
  const crowd = (n) => (n > 9 ? 0.36 : n > 6 ? 0.42 : n > 3 ? 0.52 : n > 2 ? 0.64 : n > 1 ? 0.78 : 1);
  const own = main.does ? 66 / Math.max(1.06, tall(main)) : SIZE[main.name] || 46, whole = main.n === 1 && !rest.length, towers = (f) => life(f) > life(main) * 1.6;
  let lead = own * crowd(main.n) * (bare ? (whole ? 82 / own : 1.5) : rest.length ? 0.96 : Math.max(0.6, Math.min(1.6, main.scale ** 0.35))) * (main.baby ? 0.84 : 1) * (main.pose ? 1.2 : 1);
  // Alone on a sheet it needs air all round: tails and the white rim of a sticker as well.
  lead = bare ? Math.min(lead, 82, (80 * ratio) / broad(main, 0.95)) : Math.min(lead, 86);
  // A crown may go out at the top; a roof, a lamp or a back belongs in the picture.
  const most = (f) => Math.min((bare ? 82 : TREEISH.has(f.name) ? 104 : 76) / tall(f), (78 * ratio) / (f.name === 'train' ? 2 : broad(f, 0.85))); // a long train may go out at the side
  const large = rest.filter((f) => towers(f) || f.over || (f.back && life(f) > life(main))), times = (f) => Math.max(against(f, main), f.over ? 1.5 : 0) * (f.back ? 0.8 : 1);
  // It makes room for what towers over it, but never so much that one has to look for it: rather, that one goes past the edge.
  const least = Math.min(lead, (bare ? 14 : 25) / tall(main));
  lead = Math.max(least, Math.min(lead, ...large.map((f) => most(f) / times(f))));
  const sizeOf = (f) => (large.includes(f) ? Math.min(lead * times(f), Math.max(most(f), bare ? 0 : Math.min(76 / tall(f), most(f) * 1.8))) * Math.sqrt(crowd(f.n)) : Math.max(AIR.has(f.name) ? 9 : 7, lead * times(f) * Math.sqrt(crowd(f.n))));
  const lay = (k) => {
    const out = [], flies = (f) => !bare && AIR.has(f.name) && (aloft || f === main || !towers(f)), y0 = floating ? (whole ? 72 : 70) : front;
    const step = wide(main, lead * k) * 0.94;
    let left = 50 - (step * main.n) / 2, right = 50 + (step * main.n) / 2;
    for (let i = 0; i < main.n; i++) {
      const row = main.n > 4 && i % 2, x = left + step * (i + 0.5);
      // A flock is spread over the sky, and what stands on the ground stands in a row, or in two.
      if (flies(main)) out.push({ f: main, x: main.n > 1 ? 14 + (72 * (i + 0.5)) / main.n : x, y: main.n > 1 ? near(i % 2 ? 40 : 60, 5) : metres(main) > 3 && metres(main) < 15 ? 54 : whole ? 72 : 62, size: lead * k * near(1, 0.06) });
      else out.push({ f: main, x, y: y0 - (row ? 6 : 0) - (floating && main.n > 1 ? (i % 2 ? 22 : -6) : 0), size: lead * k * (row ? 0.88 : 1) * near(1, main.n > 1 ? 0.03 : 0.02) });
    }
    const half = (right - left) / 2, back = [0, 0];
    let side = sunside === 18 ? 1 : -1, up = 0, foot = [0, 0];
    for (const f of rest) for (let i = 0; i < f.n; i++, side = -side) {
      const size = sizeOf(f) * k, w = wide(f, size), low = size < lead * k * 0.6;
      if (large.includes(f) && !flies(f)) {
        // One sees what it is about in front of it, before its corner or beside its trunk.
        const stem = TREEISH.has(f.name) ? w * 0.24 : w, at = side > 0 ? 1 : 0, off = back[at] || (flies(main) ? half - stem * 0.2 : Math.max(half * 0.4, half - stem * 0.25));
        const x = 50 + side * (off + stem / 2), y = floating ? Math.min(96, 52 + size / 2) : AFLOAT.has(f.name) && shore ? shore : y0 - (BUILT.has(f.name) ? 11 : 8);
        out.push({ f, x, y, size: TREEISH.has(f.name) && !bare ? size : Math.min(size, (y - 2) / tall(f)), behind: true });
        back[at] = off + stem * 1.1;
        const edge = x + side * (bare ? w / 2 : Math.min(34, stem * 0.38));
        [left, right] = [Math.min(left, edge), Math.max(right, edge)];
        continue;
      }
      if (flies(f)) { out.push({ f, x: 50 + side * Math.min(40, half + w * 0.7 + 4 + up * 5), y: (towers(f) ? 46 : 52) - (up++ % 3) * 11, size: Math.min(size, 30) }); continue; }
      if (floating) { out.push({ f, x: 50 + side * Math.min(38, half + w * 0.6 + 2), y: 38 + (up++ % 3) * 22, size }); continue; }
      if (low) {
        // At its feet, a little in front.
        const n = foot[side > 0 ? 1 : 0]++, x = 50 + side * (half * 0.72 + w * (0.5 + n * 0.96));
        out.push({ f, x, y: Math.min(98, y0 + 3 + (n % 2) * 1.5), size });
        [left, right] = [Math.min(left, x - w / 2), Math.max(right, x + w / 2)];
        continue;
      }
      const x = side > 0 ? right + w * 0.46 : left - w * 0.46;
      out.push({ f, x, y: y0, size });
      if (side > 0) right = x + w / 2; else left = x - w / 2;
    }
    return { out, left, right };
  };
  let done = lay(1);
  const room = bare ? 88 : 92;
  if (done.right - done.left > room) done = lay(room / (done.right - done.left));
  // A low thing with small ones beside it, such as a car and a dog, fills the picture as well as others do.
  else if (!bare && rest.length && !large.length && lead * tall(main) < 40) done = lay(Math.max(1, Math.min(62 / (done.right - done.left), 40 / (lead * tall(main)))));
  // The whole group stands in the middle; one thing alone stands on a third when there is something behind it to look at.
  const shift = 50 - (done.left + done.right) / 2 + (whole && !bare && !floating && ratio > 1.2 && !BUILT.has(main.name) && !STILL.has(main.name) && main.name !== 'train' && main.name !== 'christmastree' && main.name !== 'portrait' && !fixed ? (sunside === 18 ? 10 : -10) : 0);
  const moved = bare ? shift : Math.max(-20, Math.min(20, shift));
  return done.out.map((p) => (flown(p) ? p : { ...p, x: p.x + moved }));
  function flown(p) { return AIR.has(p.f.name) && !bare && p.f !== main && !p.behind; }
}

/**
 * @param options seed for another arrangement of the same, alone for things without scenery, say for lettering, ratio of width to height
 * @returns { script, sure, missed } or null when no part of the wish is known.
 * `missed` are words that matter and that the scene cannot show; `sure` means there are none.
 */
function compose(wish, { seed = wish, alone: only = false, say = '', ratio = 1.5, tint = 0, turn = 0 } = {}) {
  const greeting = card(wish, { seed, say, ratio });
  if (greeting) return greeting;
  const t = ` ${String(wish).toLowerCase().replace(/ (?:looking|staring|smiling|gazing) (?:at|into|towards?) (?:the camera|us|me|you)\b/g, '').replace(/[^a-z0-9' ]+/g, ' ').replace(/'s\b/g, '').replace(/\s+/g, ' ').trim()} `.trim().replace(/\b(man|woman|girl|boy|lady|child|kid|person|princess) (?:with|holding|carrying) (?:some |an? (?:bunch|bouquet) of )?(flowers|tulips|roses|daisies|sunflowers)\b/g, '$1 holding $2').replace(/\b(?:snowy|snow covered|snow topped|snow) (?:pine|fir)(?: tree)?(s?)\b/g, 'snowpine$1').replace(/\b(pine|palm|oak|birch|fir) tree(s?)\b/g, '$1$2').replace(/\bcow(boy|girl)\b/g, (_, w) => `${w === 'boy' ? 'man' : 'woman'} with a hat`)
    // Words for several people at once are drawn as those people, never as an empty place or as one alone.
    .replace(/\b(?:my |our |the |an? )?(?:(?:big|small|little|happy|young|whole) )*family\b(?! (?:of|car|house|home|tree|dinner|photo|portrait))/, 'man and woman and boy and girl').replace(/\bfamily of (?:three|3)\b/, 'man and woman and girl').replace(/\bfamily of (?:four|4|people)\b/, 'man and woman and boy and girl')
    .replace(/\b(?:an? |the |my )?(?:(?:young|happy|loving) )*(?:couple(?! of)|parents|newlyweds)\b/, 'man and woman').replace(/(?<!\b(?:two|three|four|five|six|seven|eight|nine|ten|few|some|\d+|old|young) )\b(?:a crowd of |lots of |many )?people\b/, 'woman and man and girl')
    .replace(/\bice ?creams? (?:in )?(?:an? )?(?:waffle )?cone/g, 'icecream').replace(/\b(?:stone|old|brick|arch|arched|medieval) (?:(?:stone|old|brick|arch|arched|medieval|foot) ?)*bridge\b|\bbridge (?=(?:over|across) (?:a |the )?(?:(?:small|little|quiet|wide) )?(?:river|stream|creek|brook|canal))/, 'stonebridge ');
  const kin = /man and woman and/.test(t);
  const rnd = random(`${seed}`), pick = (...a) => a[Math.floor(rnd() * a.length)], near = (v, d) => Math.round((v + (rnd() - 0.5) * 2 * d) * 10) / 10;
  // "Another one" comes as the same seed with a number behind it: every other time the light and the pose change sides.
  const other = /#\d*[02468]$/.test(`${seed}`);
  let { found, used } = subjects(t);
  const inside = !only && !say && interior(t, { subjects, rnd: random(`${seed}|room`), ratio, tint, turn, read: C.read, alive, sizes: SIZE });
  if (inside) return inside;
  believe(found);
  const words = t.split(/\s+/), missed = [];
  let left = words.map((w, i) => (used.has(i) ? '' : w)).join(' ');
  const take = (re) => { const hit = re.test(left); left = left.replace(new RegExp(re.source, 'g'), ' '); return hit; };

  // A field of one flower is a place, whatever stands in it: "a tulip field", "a girl among sunflowers".
  let field = null;
  const isField = (f) => FLOWERY.has(f.name) && f.name !== 'flower' && (/^(?:fields?|meadow|garden|bed)$/.test(words[f.end + 1] || '') || (f.many && (/\bfields?\b/.test(t) || found.length === 1 || /^(?:in|on|through|among|between|with)$/.test(words[f.at - 1] || ''))));
  const rows = found.find(isField);
  if (rows && !/\bvase\b/.test(t)) (field = rows), (found = found.filter((f) => f !== rows)), take(/\b(?:fields?|meadow|garden|bed|full)\b/);
  if (found.length > 1) found = found.filter((f) => !(f.name === 'flower' && /^(?:meadow|field|garden|bed)$/.test(words[f.end + 1] || '')));
  // "In a field of flowers" is where it is, not what it is about.
  if (found.length > 1 && /\b(?:in|on|through|among|between|with|by) (?:a |the |some )?(?:(?:field|meadow|garden|sea|lots|bed) (?:full )?of )?(?:\w+ )?(?:flowers|daisies|tulips|sunflowers|roses|poppies)\b/.test(t)) {
    const rest = found.filter((f) => !FLOWERY.has(f.name) || f.n === 1);
    if (rest.length) found = rest;
  }
  const flowery = /\b(?:flowers|daisies|tulips|sunflowers|roses|poppies)\b/.test(t);

  found = doings(found, words, take);
  // Who stands in what, or on it. What we cannot show that way is missed, never put beside it.
  let seat = null, pad = false, topic = ''; // topic: what stands on the table is what it is about, though the table is drawn first
  for (const f of [...found]) {
    const before = words.slice(Math.max(0, f.at - 4), f.at), prep = before.findLastIndex((w) => ['in', 'on', 'inside', 'into', 'onto', 'atop', 'under', 'underneath', 'below'].includes(w));
    // "In front of a house": the house is further off.
    f.back = f !== found[0] && (/\bin front of (?:\w+ ){0,2}$/.test(`${words.slice(Math.max(0, f.at - 5), f.at).join(' ')} `) || (words[f.end + 1] === 'behind' && /^(?:it|him|her|them)$/.test(words[f.end + 2])));
    if (prep < 0 || before.slice(prep + 1).some((w) => ['and', 'with', 'of', 'front', 'top'].includes(w) && w !== 'top')) continue;
    const who = found.find((o) => o !== f && o.at < f.at), word = before[prep];
    if (!who) continue;
    if (/under|below/.test(word)) { if (TREEISH.has(f.name)) f.over = true; else missed.push(`${word} ${f.as}`); continue; }
    if (f.name === 'vase' && who.name === 'flower') { found = found.filter((o) => o !== who); continue; }
    if (f.name === 'bowl' && who.name === 'bowl') { found = found.filter((o) => o !== f); continue; }
    const on = TREEISH.has(f.name) || f.name === 'branch' ? 'branch' : ['house', 'cabin'].includes(f.name) && word === 'on' ? 'roof' : f.name;
    const lands = FLOWERY.has(on) && (who.name === 'butterfly' || who.name === 'bee');
    if (on === 'table' && word === 'on' && small(who)) { topic ||= who.name; found = [f, ...found.filter((o) => o !== f)]; continue; }
    if ((SEATS[on] && (word !== 'in' || on === 'branch') && SITTERS.has(who.name) && who.n < 4 && !(on === 'mushroom' && metres(who) > 0.41)) || lands) seat = { on, who, f, lands };
    else missed.push(`${word} ${f.as}`);
  }
  if (seat) found = found.filter((f) => f !== seat.f && !(f.name === 'house' && seat.on === 'roof')), take(/\btop\b/);
  if (found.some((f) => f.name === 'stonebridge')) take(/\b(?:over|across|small|stream|creek|brook|canal)\b/);
  if (/\blily ?pads?\b/.test(t) && found[0]?.name === 'frog') (pad = true), take(/\b(?:lily ?pads?|on a|on)\b/);

  // Poses: only those that are drawn so.
  for (const f of found) {
    const can = (set, re) => { if (!set.has(f.name) || !re.test(left)) return false; take(re); return true; };
    if (can(SLEEP, /\b(?:sleeping|asleep|sleepy|napping|snoozing|dozing)\b/)) f.pose = 'asleep';
    else if (can(CURL, /\b(?:lying(?: down)?|resting|curled up|relaxing)\b/)) f.pose = 'lying';
    else if (can(SITTERS, /\b(?:sitting|sat|perched|perching)\b/)) f.pose = '', f.sits = true;
    else if (can(FEET, /\b(?:walking|strolling|prowling)\b/)) f.pose = 'walking';
    else if (KIND[f.name] && CREATURES[f.name] && !CURL.has(f.name) && !AIR.has(f.name) && !SEA.has(f.name)) take(/\b(?:walking|grazing)\b/);
    if (!CURL.has(f.name)) take(/\bstanding\b/);
    if (f.name === 'rocket' || f.name === 'bat' || (AIR.has(f.name) && !['heart', 'star'].includes(f.name))) take(/\b(?:flying|floating|past)\b/);
    if ((SEA.has(f.name) && !['crab', 'starfish'].includes(f.name)) || f.name === 'duck' || f.name === 'swan') take(/\bswimming\b/);
    if (f.name === 'person' || f.name === 'portrait' || ROLES.has(f.name)) f.dress = looks(take, left);
  }
  const has = (name) => found.some((f) => f.name === name), living = found.some((f) => alive(f.name));
  // On a string or with a basket: only what flies high with nobody near it is the large one.
  for (const f of found) if (f.name === 'balloon' && !/\b(?:hot ?air|basket|flying|over|above|through|sky|clouds?|landscape)\b/.test(t)) f.name = 'partyballoon';
  // Ours carries a basket; one on a string is another thing.
  if (has('balloon') && !take(/\bhot air\b/) && (living || !/\b(?:over|above|flying|floating|(?:in|through) the (?:sky|air|clouds))\b/.test(t))) missed.push('balloon');
  if (has('blossom')) take(/\bcherry\b/);
  if (has('umbrella') && living) missed.push('umbrella');
  if (/\b(?:in|on|above) the clouds\b/.test(t) && !found.every((f) => AIR.has(f.name) || f.name === 'rocket')) missed.push('clouds');
  if (has('christmastree')) take(/\b(?:lights?|decorations?|decorated|baubles)\b/);
  if (has('planet')) take(/\brings?\b/);
  if (has('lighthouse')) take(/\b(?:on )?(?:a |the )?(?:rocky |high )?(?:cliffs?|rocks?|coast)\b/), (found = found.filter((f) => f.name !== 'rock'));
  if (has('vase')) take(/\bflowers?\b/);
  if (has('cake')) take(/\b(?:birthday|candles?)\b/);
  if (has('bowl')) take(/\bfruits?\b/);
  const pair = /\b(\w+) and (\w+)\b/.exec(t); // "a red and blue parrot" has two colours, and we have one
  if (found.length && pair && C.read(pair[1]) && C.read(pair[2])) missed.push(pair[0]);

  const place = pad ? 'pond' : PLACES.find(([re]) => re.test(left))?.[1] || (field ? 'field' : flowery && found.length && !found.some((f) => FLOWERY.has(f.name) || STILL.has(f.name)) ? 'meadow' : undefined);
  take(/\bfull (?=moon)/);
  const dark = take(/\bdark (?=forest|woods?|night|sky|sea)/);
  const night = /\bmoon/.test(t) && place !== 'moon', rainbow = take(/\brainbows?\b/), aurora = take(/\b(?:aurora|northern lights)\b/), fall = take(AUTUMN);
  const rain = /\b(?:rain|rainy|raining|storm|stormy)\b/.test(t), snowing = /\bsnow(?:y|ing)?\b/.test(t), fog = /\b(?:fog|foggy|mist|misty)\b/.test(t);
  let time = aurora ? 'night' : TIMES.find(([re]) => re.test(left.replace(/\bon the moon\b/, '')))?.[1];
  if (dark) time ||= 'night';
  for (const [re] of [...PLACES, ...TIMES]) take(re);
  // The colour of the dress is the colour of whoever wears it.
  const worn = /(\w+) (?:dress|shirt|coat|jacket|sweater|jumper|t shirt)\b/.exec(left), who = found.find((f) => f.name === 'person');
  if (who && worn && C.read(worn[1])) {
    who.colour ||= C.read(worn[1]);
    take(new RegExp(`\\b(?:wearing )?(?:a |an )?${worn[0]}\\b`));
  }
  take(/\b(?:sun|sky|clouds?|river|road|path|water|trees?|flowers?)\b/);
  missed.push(...left.split(/\s+/).filter((w) => w && !PLAIN.has(w) && !C.read(w) && !/^\d+$/.test(w)));
  if (!found.length && !place && !time && !fall && !rainbow) return null;

  // Of two animals named together the one that is larger in life leads: "a mouse and an elephant".
  const both = found.filter((f, i) => alive(f.name) && (!i || words.slice(found[0].end + 1, f.at).includes('and')));
  if (both.length > 1) found = [...both.sort((a, b) => (life(b) > life(a) * 1.6 ? 1 : life(a) > life(b) * 1.6 ? -1 : a.at - b.at)), ...found.filter((f) => !both.includes(f))];
  const main = found[0], kind = main?.name, outside = found.some((f) => BUILT.has(f.name) || TREEISH.has(f.name) || ['car', 'train', 'boat', 'ship', 'bench', 'fence', 'campfire'].includes(f.name));
  // One place has to suit them all: no boat on the grass, no rabbit under water, no earth on a hill.
  const boat = found.some((f) => AFLOAT.has(f.name)), ashore = found.some((f) => !SEA.has(f.name) && alive(f.name));
  let where = place || (seat?.on === 'roof' ? 'city' : ['table', 'sofa', 'chair'].includes(seat?.on) || (main?.does?.[0] === 'sitting' && ['sofa', 'chair'].includes(main.does[1])) ? 'still' : seat ? 'hills' : SPACE.has(kind) || found.some((f) => f.name === 'planet' || f.name === 'earth') ? 'space' : boat ? (ashore && kind !== 'boat' && kind !== 'ship' ? 'beach' : 'sea') : ashore && kind === 'turtle' ? 'beach' : SEA.has(kind) && kind !== 'crab' ? 'reef' : kind === 'boat' || kind === 'ship' || kind === 'lighthouse' ? 'sea' : kind === 'crab' || kind === 'palm' ? 'beach' : kind === 'cactus' ? 'desert' : kind === 'penguin' || kind === 'snowman' || kind === 'snowpine' || kind === 'christmastree' ? 'snow' : kind === 'lantern' ? 'city' : (STILL.has(kind) && !outside) || kind === 'portrait' ? 'still' : KIND[kind] && !fall && !(time === 'winter' && KIND[kind].home === 'hills') && KIND[kind].home !== 'still' ? KIND[kind].home : fall ? 'hills' : time === 'winter' ? 'snow' : 'hills');
  if (kind === 'stonebridge') where = 'river'; else if (kind === 'bridge' && !place) where = 'strait'; else if (where === 'street' && outside && !found.every((f) => ['car', 'bench', 'person'].includes(f.name))) where = 'city';
  // In the water a turtle is another animal: it has wings for arms.
  if (['reef', 'sea'].includes(where)) for (const f of found) if (f.name === 'turtle') f.name = 'seaturtle';
  time ||= where === 'reef' ? 'underwater' : where === 'space' || where === 'moon' ? 'space' : kind === 'christmastree' || kind === 'hauntedhouse' || kind === 'bat' || kind === 'ghost' || kind === 'ufo' || kind === 'witch' || kind === 'santa' || seat?.on === 'roof' ? 'night' : where === 'snow' ? 'winter' : where === 'still' ? 'studio' : where === 'city' || where === 'street' ? pick('dusk', 'day') : 'day';
  if (kind === 'christmastree' && time === 'winter') time = 'night';
  if (where === 'reef') time = 'underwater';
  if (where === 'space' || where === 'moon') time = 'space';
  const late = ['night', 'dusk'].includes(time), sunside = other ? 96 - pick(18, 78) : pick(18, 78), white = where === 'snow' || time === 'winter' || (snowing && where !== 'moon');
  const s = [];
  const sky = () => {
    s.push(`sky ${time}`);
    if (late || night) s.push(`moon ${sunside} ${near(20, 4)} ${near(7, 1)}${rnd() < 0.3 ? ' crescent' : ''}`);
    else if (['day', 'dawn', 'winter'].includes(time)) s.push(`sun ${sunside} ${time === 'dawn' ? 44 : near(18, 4)} ${near(6, 0.8)}`);
    else if (time === 'sunset') s.push(`sun ${sunside === 18 ? 30 : 68} 50 7`);
    if (aurora) s.push('aurora');
    if (!aurora && !late) s.push(`clouds ${time === 'overcast' || time === 'storm' ? 8 : Math.round(near(5, 1.4))}`);
    if (rainbow) s.push('rainbow 50 68 56');
  };
  // Where the main thing stands: a third from the side when there is something to look at behind it.
  let front = 90, back = [], over = [];
  const treeKind = fall ? 'autumn' : white ? 'snowpine' : pick('tree', 'oak'), afloat = ['boat', 'ship', 'duck', 'swan'].includes(kind);
  const make = {
    hills() { sky(); s.push(`hills ${near(62, 2)} ${fall ? '#c9a052 ' : ''}3 14${rnd() < 0.5 && !fall ? ' trees' : ''}`); if (!seat && kind !== 'train' && (!BUILT.has(kind) || rnd() < 0.6)) s.push(`${/river/.test(t) ? 'river' : 'road'} ${sunside === 18 ? 22 : 78} 63 28${sunside === 18 ? '' : ' left'}`); back.push(`scatter ${fall ? 13 : 8} ${treeKind} 2 65 96 12 ${near(17, 2)}${fall ? ' orange gold rust' : ''}`); if (!fall && !white) over.push(`flowers ${kind === 'train' ? 99 : 92} ${late ? 14 : 34}`); },
    meadow() { sky(); s.push(`hills ${near(58, 2)} 3 12 trees`); back.push(`scatter 5 ${pick('blossom', 'tree')} 4 62 92 6 19`); over.push('meadow 80 90'); front = 91; },
    // Small and close together far away, large in front: rows that lead into the distance.
    field() { sky(); s.push(`hills 58 ${near(2, 0)} 9 trees`, 'ground 64 #5f9a48'); const c = field.colour ? ` ${field.colour}` : field.name === 'tulip' ? ' #e8445a #f7a928 #ec7fa9' : field.name === 'lavender' ? ' #8f6fd0 #7d5cc4' : ''; for (const [n, y, h, size] of [[60, 65, 3, 4], [54, 69, 4, 6.5], [44, 75, 5, 10]]) back.push(`scatter ${n} ${field.name} -2 ${y} 104 ${h} ${size}${c}`); over.push(`scatter 26 ${field.name} -2 86 104 6 15${c}`, `scatter ${main ? 9 : 14} ${field.name} -2 99 104 6 ${main ? 20 : 27}${c}`); front = 86; },
    mountains() { sky(); s.push(`mountains ${near(62, 2)} ${pick('#6f7fae', '#7a7fb0', '#64789c')} 40 5`, `hills 68${white ? ' white' : ''} 2 6`); if (!main) s.push(`lake ${near(50, 6)} 80 ${near(62, 6)}`); back.push(`scatter 16 ${white ? 'snowpine' : fall ? 'autumn' : 'pine'} 0 69 100 5 15${fall ? ' orange gold rust' : ''}`); over.push(...(rnd() < 0.7 ? [`${white ? 'snowpine' : 'pine'} ${sunside === 18 ? 95 : 5} 99 ${near(56, 4)}`] : [])); },
    pond() { sky(); s.push(`hills 56 3 9 trees`); back.push(`scatter 9 ${treeKind} 0 62 100 3 17`); s.push('sea 65 #4a9a9c'); front = 89; },
    lake() { sky(); s.push(`mountains 58 #7a8ab4 26 5`, 'hills 63 3 6', `lake 50 78 86`); back.push(`scatter 10 ${treeKind === 'tree' ? 'pine' : treeKind} 0 64 100 4 15`); over.push('grass 96 60 7'); front = afloat ? 83 : 95; },
    sea() { sky(); if (rnd() < 0.6) s.push(`mountains 60 ${pick('#7a86b4', '#8a7fb0')} 13 7 bare`); s.push('sea 60'); if (kind === 'lighthouse') s.push(`blob #6f6a76 -4 104 -2 86 14 80 34 82 46 90 54 104`); if (!late) back.push(`bird ${near(46, 6)} 26 5 white`, `bird ${near(56, 5)} 20 4 white flip`); front = 84; },
    beach() { sky(); s.push(`sea 56 ${pick('#2f9fc4', '#2f8fc4')}`, 'beach 79'); if (kind !== 'palm') over.push(`palm ${sunside === 18 ? 91 : 9} 94 72${sunside === 18 ? ' flip' : ''}`); back.push(`boat ${near(62, 8)} 65 12 white`); front = 94; },
    forest() { sky(); const k = fall ? 'autumn' : white ? 'snowpine' : /jungle/.test(t) ? 'palm' : 'pine'; s.push(`forest 66 30 ${k}`, 'fog 68'); back.push(`scatter 7 ${k === 'pine' ? 'oak' : k} 0 76 100 8 34${fall ? ' orange gold rust' : ''}`); over.push(...(white ? [] : [`grass 95 70 6`, 'mushroom 12 97 9 red', 'mushroom 16 98 6 red'])); front = 93; },
    city() { sky(); s.push(`city 82 ${late ? '#5b5f8f' : '#7f8db4'} 48 3`, `floor 84 ${late ? '#4d4a63' : '#c3c0c8'}`); if (kind !== 'lantern' && !seat) over.push(`lantern ${sunside === 18 ? 90 : 10} 97 58`); front = 95; },
    street() { sky(); const wet = rain || time === 'storm'; s.push(`city 60 ${late ? '#5b5f8f' : '#9aa6c4'} 20 2`, `street 58 ${Math.floor(rnd() * 7)}${wet ? ' wet' : ''}`); for (const [x, y, h] of [[sunside === 18 ? 31 : 69, 73, 26], [sunside === 18 ? 64.5 : 35.5, 68.4, 16], [sunside === 18 ? 88 : 12, 91, 58]]) back.push(`lantern ${x} ${y} ${h}`); if (!found.some((f) => f.name === 'car')) back.push(`car ${sunside === 18 ? 63 : 37} 80 ${ratio > 1.15 ? 13 : 10} ${pick('#e0a53f', '#c8503f', '#4f86a8')}${sunside === 18 ? '' : ' flip'}`); if (wet && !found.some((f) => alive(f.name))) back.push(`${pick('woman', 'man')} ${sunside === 18 ? 34 : 66} 94 38 ${pick('#c8503f', '#3f6fb5', '#e0a53f')} holding:umbrella ${pick('#e5484d', '#f0b429', '#3f8fd0')}`); front = 95; },
    strait() { sky(); s.push(`mountains 63 ${pick('#7a86b4', '#8a7fb0')} 17 7 bare`, 'sea 63', 'blob #6f8f5a -4 74 -2 58 8 54 17 60 21 70 24 75', 'blob #638550 104 74 102 56 92 52 83 60 80 70 76 75', `boat ${near(56, 6)} 80 11 white`); over.push(`pine ${sunside === 18 ? 95 : 5} 100 46`, `pine ${sunside === 18 ? 88 : 12} 101 32`, 'grass 98 50 5'); front = 76; },
    river() { sky(); s.push('hills 57 3 14 trees'); back.push(`scatter 10 ${treeKind} 0 68 100 5 24${fall ? ' orange gold rust' : ''}`); s.push('ground 68 #6fa653', 'sea 77 #4f93b8'); over.push('blob #5f9a48 -6 108 -4 92 14 90 30 95 44 101 50 108', 'blob #568f43 106 108 104 90 88 91 74 96 62 102 58 108', 'flowers 97 18'); front = 81; },
    desert() { s.push(`sky ${time}`); s.push(time === 'day' ? `sun ${sunside} 18 7` : late ? `moon ${sunside} 20 7` : `sun ${sunside === 18 ? 30 : 68} 47 7`); s.push('dunes 60'); if (kind !== 'cactus') back.push('cactus 14 82 26', 'cactus 84 76 17'); back.push('rock 74 90 7 #b98a5e', 'rock 22 94 5 #b98a5e'); front = 92; },
    snow() { time = ['day', 'studio'].includes(time) ? 'winter' : time; sky(); s.push(`mountains 58 #8fa3c8 26 5`, `forest 65 20 snowpine`, 'hills 70 white 2 5'); if (!found.some((f) => BUILT.has(f.name)) && kind !== 'christmastree' && rnd() < 0.6) back.push(`cabin ${sunside === 18 ? 22 : 80} 79 20`); if (kind !== 'christmastree') over.push(`snowpine ${sunside === 18 ? 4 : 96} 99 ${near(58, 4)}`); over.push('snow 120'); front = 93; },
    reef() { s.push('sky underwater', 'bubbles', 'ground 85'); back.push('scatter 8 rock 2 88 96 10 8 #6a7fa8', ...(kind === 'fish' ? [] : ['scatter 6 fish 8 18 84 38 9 orange yellow coral'])); s.push(...[6, 14, 88, 95].map((x) => `brush marker ${near(1.4, 0.3)} ${pick('#3fa57e', '#d9607c', '#e08a4a')} ${x} 90 ${x + 1.5} 78 ${x - 1} 68 ${x + 1} ${near(56, 6)}`)); front = ['octopus', 'crab', 'starfish'].includes(kind) ? 93 : 70; },
    space() { s.push('sky space', 'nebula', 'stars 220'); if (!SPACE.has(kind) || kind === 'rocket') found.some((f) => f.name === 'planet') || back.push(`planet ${sunside} ${near(38, 5)} 24`, `moon ${100 - sunside} 18 4`); else back.push(`moon ${sunside} 20 6`, `rocket ${100 - sunside} 84 20 turn:28`); front = kind === 'rocket' ? 76 : 78; },
    moon() { s.push('sky space', 'stars 200', `earth ${sunside} 40 24`, 'ground 74 #b4b2c4', ...[[16, 82, 7], [82, 80, 5], [66, 92, 8], [30, 95, 5]].flatMap(([x, y, r]) => [`oval ${x} ${y} ${r} ${r * 0.28} #8d8ba3 flat noline`, `oval ${x} ${y + 0.5} ${r * 0.86} ${r * 0.2} #a3a1b6 flat noline`])); front = 90; },
    still() { const c = pick(['#fbe3d0', '#f3b79c'], ['#d6e8e4', '#7fb3ac'], ['#e8def4', '#b49ad4'], ['#fdeec2', '#f2c46a']); s.push(`paper ${c[0]} ${c[1]}`, `glow 50 46 46 white`); if (!HUNG.has(kind)) s.push(`floor 80 ${c[1]}`); front = kind === 'portrait' ? 100 : HUNG.has(kind) ? (kind === 'heart' || kind === 'star' ? 80 : 85) : 90; },
  };
  // On a screen or a sheet of paper: only what they asked for, no scenery.
  const bare = only && found.length > 0;
  if (bare) s.push('clear'), (back = []), (front = 92);
  else make[where]();
  s.push(...back);
  if (!bare && found.some((f) => f.name === 'train')) s.push(`rails ${front}`);
  if (pad) s.push('oval 50 88.6 34 7 #3f8a50', 'oval 50 87.4 33 6.4 #67b45f flat noline', ...[[84, 80, 9], [15, 78, 8], [74, 70, 4], [30, 71, 4], [92, 94, 12], [7, 95, 11]].map(([x, y, r]) => `oval ${x} ${y} ${r} ${r * 0.22} #4f9a55 flat`)), (front = 89);

  // Another seed is another animal: on its feet or sitting down, in another coat, seen past a branch or not.
  const luck = random(`${seed}|look`), up = random(`${String(seed).replace(/#\d+$/, '')}|pose`)() < 0.45 !== other;
  for (const f of found) {
    if (f.pose === undefined && !f.sits && FEET.has(f.name) && found.length === 1 && f.n === 1 && !f.baby && !seat && !bare && up) f.pose = 'walking';
    // Somebody alone in the picture greets you.
    if (f.name === 'person' && !f.does && !f.old && found.length === 1 && f.n === 1) f.waves = true;
    if (!f.colour && COATS[f.name] && luck() < 0.6) f.coat = COATS[f.name][Math.floor(luck() * COATS[f.name].length)];
  }
  if (!bare && main && ['hills', 'forest', 'lake', 'mountains', 'meadow'].includes(where) && !BUILT.has(kind) && !fall && !white && luck() < 0.45) over.push(`frame ${sunside === 18 ? 'right' : 'left'}`);
  if (where === 'forest' && !late && !bare && !fog && time !== 'storm') over.push('shafts');
  const skins = ['light skin', 'brown skin', 'tan skin', 'dark skin', 'fair skin'], one = kin && skins[Math.floor(rnd() * 5)]; // a family takes after each other
  let bunch = 0; // several balloons come in several colours
  const line = (f, x, y, size, o = '') => {
    if (f.name === 'partyballoon' && f.n > 1 && !f.colour) f = { ...f, coat: ['#e5484d', '#f0b429', '#3f8fd0', '#4fa38b', '#8f6fd0', '#ec7fa9'][bunch++ % 6] };
    if (f.mate) {
      const { mate, ...me } = f, [seat, colour] = [f.does[1], f.thing], d = (size * (seat === 'sofa' ? 0.24 : 0.22)) / ratio, free = { does: ['sitting', 'air'], thing: null };
      return [`${seat} ${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10} ${Math.round(size * (seat === 'sofa' ? 9.2 : 11.8)) / 10}${colour ? ` ${colour}` : ''}`, line({ ...me, ...free }, x - d, y, size, o), line({ ...mate, ...free, coat: mate.coat || (mate.colour ? null : pick('#e5484d', '#8655c7', '#23a094')) }, x + d, y, size, o)].join(' | ');
    }
    if (f.pose === 'walking') size = Math.min(size * 1.22, (80 * ratio) / 1.38); // from the side it is longer than it is high
    const role = ROLES.has(f.name), human = f.name === 'person' || f.name === 'portrait' || role, dress = (f.dress || []).join(' '), hair = / hair/.test(dress);
    const extra = human ? ` ${one || skins[Math.floor(rnd() * 5)]}${f.old ? ' old' : ''}${hair || role ? '' : f.old ? ` ${pick('grey', 'white')} hair` : ` ${pick('black', 'brown', 'auburn', 'blond')} hair`}` : '';
    const says = f.name === 'person' && /man|woman|boy|girl|child|kid/.test(f.as) ? f.as : f.name;
    const locks = f.name === 'portrait' && !/\b(?:long|short|curly)\b/.test(dress) ? (/woman|girl/.test(f.as) ? (f.old ? ' bun' : pick(' long', ' long', ' curly', ' bun')) : f.old ? ' short' : pick(' short', ' short', ' curly')) : f.old && f.as === 'woman' && !/\b(?:long|short|curly)\b/.test(dress) ? ' bun' : '';
    const alone = found.length === 1 && f.n === 1, turned = x > 55 && !BUILT.has(f.name) && f.name !== 'train' && f.name !== 'portrait' && !(alone && SPACE.has(f.name));
    return `${says} ${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10} ${Math.round(size * 10) / 10}${f.colour || f.coat ? ` ${f.colour || f.coat}` : f.thing ? ` ${pick('#3f7fdc', '#4fa35b', '#8655c7', '#23a094')}` : ''}${f.thing ? ` ${f.thing}` : ''}${locks}${dress ? ` ${dress}` : ''}${extra}${f.pose ? ` ${f.pose}` : ''}${f.does ? ` ${f.does.filter(Boolean).join(':')}` : ''}${f.waves ? ' wave' : ''}${f.name === 'duck' && afloat && ['lake', 'sea', 'pond'].includes(where) ? ' swimming' : ''}${f.name === 'portrait' && /^(?:man|boy)$/.test(f.as) ? ' man' : ''}${(f.faces ?? turned) ? ' flip' : ''}${f.name === 'rocket' && where === 'space' ? ' turn:22' : ''}${o}`;
  };
  if (seat) {
    // The seat comes first, then whoever sits on it, side by side.
    const bough = seat.on === 'branch', [up, tall, small] = seat.lands ? [0.8, 64, 24] : bough && bare ? [0, 40, 50] : SEATS[seat.on], big = tall * Math.min(1, ratio / 1.25), y = bough && bare ? 74 : seat.on === 'branch' ? 60 : seat.on === 'roof' ? 72 : bare ? 94 : 95;
    // A bough reaches in from the right: its trunk stands at the edge. Without scenery there is only the bough.
    const bx = bough && !bare ? 94 - (116 * big) / 100 / ratio : 50, cx = bough && !bare ? bx - (34 * big) / 100 / ratio : seat.lands ? 53 : 50;
    // A bird on a bench is smaller than a bear on it.
    const own = seat.lands ? 1 : Math.max(0.55, Math.min(1.25, Math.sqrt(life(seat.who) / 0.42 / seat.f.scale)));
    const n = seat.who.n, size = small * own * (big / tall) * (n > 2 ? 0.7 : n > 1 ? 0.88 : 1) * (seat.who.pose ? 1.1 : 1), step = (size * 0.84) / ratio;
    found = found.filter((f) => f !== seat.who);
    // Whatever else there is stands left and right, behind it when it is much larger.
    for (const [i, f] of found.entries()) {
      const towers = life(f) > life(seat.who) * 1.6, to = AIR.has(f.name) ? Math.min(24, size * against(f, seat.who)) : Math.min((TREEISH.has(f.name) ? 96 : 70) / high(f.name), (60 * ratio) / (WIDE[f.name] || 0.85), size * against(f, seat.who));
      s.push(line(f, i % 2 ? 84 : 15, AIR.has(f.name) ? 30 : towers ? 86 : 96, to, towers ? ' behind' : ''));
    }
    s.push(`${seat.on} ${Math.round(bx * 10) / 10} ${y} ${Math.round(big * 10) / 10}${seat.f.colour ? ` ${seat.f.colour}` : ''}`);
    for (let i = 0; i < n; i++) s.push(line(seat.who, cx + (i - (n - 1) / 2) * step, y - up * big, size, ' near'));
  }
  const groups = found.filter((f) => !(TREEISH.has(f.name) && f.many && found.length > 1)), woods = found.filter((f) => !groups.includes(f));
  for (const f of woods) s.push(`scatter ${Math.max(9, f.n * 2)} ${f.name} 4 70 92 10 ${Math.round((SIZE[f.name] || 50) * (life(found[0]) < 4 && !bare ? 0.7 : 0.42))}`); // beside a cat they are tall trees, beyond a house a far wood
  if (groups.length && !(groups[0].many && TREEISH.has(groups[0].name))) {
    if (!seat) {
      const laid = layOut(groups, { front, ratio, fixed: pad || (where === 'lake' && afloat), shore: where === 'beach' ? 81 : 0, floating: !bare && (where === 'space' || (where === 'reef' && !['octopus', 'crab', 'starfish'].includes(kind))), bare, aloft: /\b(?:over|above|flying|floating|in the (?:sky|air))\b/.test(t), rnd, sunside }).sort((a, b) => (b.behind ? 1 : 0) - (a.behind ? 1 : 0) || a.y - b.y);
      // A bridge reaches both sides.
      if (!bare) for (const p of laid) if (['bridge', 'stonebridge'].includes(p.f.name) && p.f === main && ['strait', 'river'].includes(where)) p.size *= 1.18;
      // What was put on the table stands on it, side by side, large enough to be seen.
      const desk = !/\b(?:under|beside|next to|behind)\b/.test(t) && laid.find((p) => p.f.name === 'table'), on = desk ? laid.filter((p) => small(p.f)) : [];
      on.forEach((p, i) => { const w = (desk.size * 1.02) / ratio; p.x = desk.x + (on.length > 1 ? (i / (on.length - 1) - 0.5) * w * 0.7 : 0); p.y = desk.y - desk.size * 0.67 + (i % 2) * desk.size * 0.03; p.size = Math.max(desk.size * 0.2, Math.min((desk.size * 0.62) / tall(p.f), (w / on.length) * ratio * 0.92 / broad(p.f, 0.85), p.size * 1.9)); p.behind = false; });
      if (on.length) { desk.x = 50; laid.sort((a, b) => on.includes(a) - on.includes(b)); const off = 50 - on.reduce((sum, p) => sum + p.x, 0) / on.length; on.forEach((p) => (p.x += off)); }
      // Two that meet look at each other.
      if (laid.length === 2 && laid.every((p) => alive(p.f.name) && p.f.n === 1) && laid[0].f !== laid[1].f) for (const [p, q] of [laid, [...laid].reverse()]) if (KIND[p.f.name] || p.f.name === 'horse' || p.f.name === 'unicorn') p.f.faces = q.x < p.x;
      // A train with company: its rails lie under it and nobody stands on them. Behind somebody its engine is in the picture, and what goes out at the side is the last coach.
      const train = laid.length > 1 && laid.find((p) => p.f.name === 'train');
      if (train) { train.y -= train.behind ? 3 : 10; const at = s.indexOf(`rails ${front}`); if (at >= 0) s[at] = `rails ${Math.round(train.y * 10) / 10}`; laid.sort((a, b) => (b === train) - (a === train)); }
      s.push(...laid.map((p) => line(p.f, p.x, p.y, p.size, `${p.behind && !bare ? ' behind' : ''}${p === train && p.behind && p.x < 50 ? ' flip' : ''}`)));
    }
  } else if (groups.length) s.push(`scatter 12 ${groups[0].name} 4 72 92 22 ${Math.round((SIZE[groups[0].name] || 50) * 0.62)}`);
  if (where === 'sea' && SWIMMERS.has(kind)) s.push(`waterline ${kind === 'dolphin' ? 80 : 74} 50 70`);
  if (!bare) s.push(...over);
  if (say) s.push(`text 50 ${where === 'still' || bare ? 11 : 12} 9 "${say.replace(/["|\n]/g, '')}"${/still/.test(where) ? ' #3b2a3f' : ''}`);
  if (bare) return { script: uncut(s.flatMap((x) => x.split(' | ')), ratio, say ? 18 : 4).join(' | '), sure: !missed.length, missed, subject: topic || kind };
  if (rain) s.push('rain 90');
  if (snowing && where !== 'snow') s.push('snow 110');
  if (fog && where !== 'forest') s.push('fog 62');
  if (where === 'still' && kind === 'cake') s.push('confetti 60');
  // Clouds, hills and trees fall differently in every picture.
  s.push(`seed ${Math.floor(luck() * 9000) + 1}`);
  return { script: s.join(' | '), sure: !missed.length && (!!main || !!place || !!time), missed, subject: topic || kind || (field ? field.name : where) };
}

const SKY = [[/\b(?:sunset|evening|golden hour)\b/, 'sunset'], [/\b(?:sunrise|dawn|morning)\b/, 'dawn'], [/\b(?:dusk|twilight)\b/, 'dusk'], [/\b(?:night|midnight|dark)\b/, 'night'], [/\b(?:storm|stormy|rain|raining|rainy)\b/, 'storm'], [/\b(?:winter|snow|snowing|snowy)\b/, 'winter'], [/\b(?:day|daytime|sunny|noon)\b/, 'day'], [/\b(?:cloudy|overcast)\b/, 'overcast']];

/**
 * Changes a script as asked: another hour, one thing more, one thing less, another colour.
 * @returns the new script, or null when that takes more than this
 */
function alter(script, change) {
  const t = String(change).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const items = script.split('|').map((x) => x.trim()), nameOf = (x) => x.split(' ')[0];
  const known = (w) => subjects(w).found;
  let m;
  if ((m = /^(?:now |and |also |but )*(?:add|put|give (?:him|her|it)|include|draw) (.+?)(?: (?:in|on|to|into) the (?:sky|background|foreground|picture|image|scene|left|right|front|back))?$/.exec(t))) {
    const what = known(m[1]), sky = /\b(?:rainbow|moon|sun|clouds?|stars|snow|rain|fog|flowers|grass|aurora)\b/.exec(m[1]);
    const rest = m[1].split(' ').filter((w) => !PLAIN.has(w) && !C.read(w) && !subjects(w).found.length && !NUMBERS[w] && !(sky && w.startsWith(sky[0].replace(/s$/, ''))));
    if (rest.length || (!what.length && !sky)) return null;
    if (sky && !what.length) {
      const word = sky[0], line = { rainbow: 'rainbow 50 68 56', moon: 'moon 24 18 7', sun: 'sun 24 18 6', cloud: 'clouds 5', clouds: 'clouds 5', stars: 'stars 140', snow: 'snow 120', rain: 'rain 90', fog: 'fog 62', flowers: 'flowers 92 34', grass: 'grass 93 90', aurora: 'aurora' }[word];
      if (['snow', 'rain', 'fog', 'flowers', 'grass'].includes(word)) items.push(line);
      else items.splice(items.findIndex((x) => /^(?:sky|paper)\b/.test(x)) + 1, 0, line);
      return items.join(' | ');
    }
    // New things take the free side.
    const busy = items.filter((x) => PLACED.has(nameOf(x)) || ALIASES[nameOf(x)]).map((x) => Number(x.split(' ')[1])).filter(Number.isFinite);
    const free = [18, 82, 34, 66, 50].sort((a, b) => Math.min(...busy.map((x) => Math.abs(x - b)), 99) - Math.min(...busy.map((x) => Math.abs(x - a)), 99));
    // As large as it is in life beside what the picture is about: the thing in front that stands nearest the middle.
    const at = items.reduce((best, x, i) => { const [n, X, Y] = x.split(' '), off = Math.abs(X - 50); return known(n).length && off < 26 && Y > 68 && (best < 0 || off < Math.abs(items[best].split(' ')[1] - 50)) ? i : best; }, -1);
    const main = at < 0 ? null : { ...known(nameOf(items[at]))[0], size: (Number(items[at].split(' ')[3]) || 40) / (/ walking\b/.test(items[at]) ? 1.22 : 1) };
    let k = 0;
    const behind = [];
    for (const f of what) for (let i = 0; i < Math.min(5, f.n); i++) {
      const towers = main && !AIR.has(f.name) && life(f) > life(main) * 1.6;
      const size = AIR.has(f.name) ? (SIZE[f.name] || 40) * 0.42 : !main ? (SIZE[f.name] || 40) * 0.62 : Math.max(7, Math.min(main.size * against(f, main), (TREEISH.has(f.name) ? 100 : 74) / high(f.name), 105 / (WIDE[f.name] || 0.85)));
      (towers ? behind : items).push(`${f.as === f.name || CREATURES[f.name] ? f.name : f.as} ${free[k++ % free.length]} ${AIR.has(f.name) ? 26 + (k % 2) * 7 : towers ? 82 : 91} ${Math.round(size)}${f.colour ? ` ${f.colour}` : ''}${towers ? ' behind' : ''}`);
    }
    if (behind.length) items.splice(at, 0, ...behind);
    return items.join(' | ');
  }
  if ((m = /^(?:now |and |also |but )*(?:remove|take (?:away|out|off)|get rid of|erase|lose|without) (?:the |all the |that |his |her )?(\w+)(?: \w+)?$/.exec(t))) {
    const name = known(m[1])[0]?.name || m[1].replace(/s$/, ''), left = items.filter((x) => { const n = nameOf(x); return !(n === name || n === `${name}s` || n.replace(/s$/, '') === name || ALIASES[n] === name || (n === 'scatter' && x.split(' ').includes(name)) || (name === 'tree' && (/^(?:pine|oak|autumn|birch|blossom|snowpine|forest)$/.test(n) || /^scatter \d+ (?:tree|oak|pine|autumn|birch|blossom|snowpine)\b/.test(x)))); });
    return left.length < items.length && left.length ? left.join(' | ') : null;
  }
  if ((m = /^(?:now |and |also |but )*(?:make|paint|colou?r|turn) (?:the |his |her |its )?(\w+) (?:to )?(?:(?:dark|light|bright) )?(\w+)$/.exec(t))) {
    const colour = C.read(t.split(' ').slice(-2).join(' ')) || C.read(m[2]), one = known(m[1])[0]?.name;
    if (colour && one && !['it', 'that', 'this'].includes(m[1])) {
      let hit = false;
      const out = items.map((x) => {
        const n = nameOf(x);
        if (n !== one && ALIASES[n] !== one && !(n === 'scatter' && x.split(' ').includes(one))) return x;
        hit = true;
        return `${x.split(' ').filter((w, i) => i === 0 || !C.read(w)).join(' ')} ${colour}`;
      });
      return hit ? out.join(' | ') : null;
    }
  }
  const hour = SKY.find(([re]) => re.test(t))?.[1], plain = t.replace(/\b(?:now|and|make|it|the|sky|at|in|a|to|be|scene|picture|time|turn|change|into|with|sun|moon|light|look|like|with|some)\b/g, '').replace(/\b(?:sunset|evening|golden hour|sunrise|dawn|morning|dusk|twilight|night|midnight|storm|stormy|rain|raining|rainy|winter|snow|snowing|snowy|day|daytime|sunny|noon|cloudy|overcast)\b/g, '').trim();
  if (hour && !plain && items.some((x) => /^sky\b/.test(x)) && !/\b(?:underwater|space)\b/.test(items.find((x) => /^sky\b/.test(x)))) {
    const out = items.filter((x) => !/^(?:sun|moon|clouds|stars|rain|snow)\b/.test(x)).map((x) => (/^sky\b/.test(x) ? `sky ${hour}` : x)), late = ['night', 'dusk'].includes(hour);
    out.splice(1, 0, late ? 'moon 76 20 7' : hour === 'sunset' || hour === 'dawn' ? 'sun 70 50 7' : 'sun 76 18 6', ...(late ? [] : [`clouds ${hour === 'storm' || hour === 'overcast' ? 8 : 5}`]));
    if (hour === 'storm') out.push('rain 90');
    if (hour === 'winter') out.push('snow 120');
    return out.join(' | ');
  }
  return null;
}

module.exports = { compose, alter, subjects, high, PLACES };
