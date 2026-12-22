'use strict';
// Turns simple words into a composed scene, without asking a model:
// "a fox in the snow at sunset" becomes a script for scene.js. Subjects sit on
// the thirds, near things frame the far ones, and the light fits the hour.
const { random, timeOf } = require('./pic');
const C = require('./colour');
const { PLACED, ALIASES } = require('./scene');
const { CREATURES } = require('./creatures');

const NUMBERS = { a: 1, an: 1, one: 1, the: 1, my: 1, two: 2, couple: 2, pair: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, few: 3, some: 3, several: 4, many: 7, family: 4, group: 5, flock: 7, herd: 5, bunch: 5, lots: 8, field: 14 };
const SEA = new Set(['fish', 'whale', 'octopus', 'turtle', 'crab']);
const AIR = new Set(['bird', 'butterfly', 'bee', 'balloon', 'heart', 'star']);
const SPACE = new Set(['rocket', 'planet', 'earth']);
const PLANTS = new Set(['tree', 'oak', 'blossom', 'autumn', 'pine', 'fir', 'snowpine', 'palm', 'birch', 'bush', 'cactus', 'flower', 'daisy', 'sunflower', 'tulip', 'rose', 'mushroom', 'grass']);
const FLOWERY = new Set(['flower', 'daisy', 'sunflower', 'tulip', 'rose']);
const BUILT = new Set(['house', 'cabin', 'castle', 'lighthouse', 'windmill', 'bridge', 'tent']);
const STILL = new Set(['cup', 'cake', 'gift', 'crown', 'apple', 'book', 'guitar', 'heart', 'star', 'robot', 'vase', 'bowl']);
// How tall things look best beside each other, in percent of the picture's height.
const SIZE = { vase: 60, bowl: 48, horse: 50, unicorn: 50, mouse: 26, bee: 24, snail: 26, butterfly: 34, bird: 30, crab: 28, rabbit: 36, duck: 32, cat: 44, dog: 44, fox: 46, pig: 44, bear: 54, elephant: 56, dinosaur: 60, whale: 44, person: 56, house: 46, cabin: 42, castle: 60, lighthouse: 64, windmill: 58, rocket: 54, car: 30, train: 34, boat: 42, ship: 42, tree: 62, oak: 62, palm: 62, blossom: 62, autumn: 62, pine: 62, balloon: 52, flower: 52, rose: 60, sunflower: 66, tulip: 52, portrait: 84, daisy: 50, mushroom: 40, cup: 44, cake: 56, gift: 46, crown: 40, robot: 60, snowman: 56, planet: 52, earth: 54, campfire: 32, bench: 26, pumpkin: 34, heart: 56, star: 56, guitar: 66, apple: 46, book: 38 };

// Words that carry no picture of their own.
const PLAIN = new Set('a an the my our your some any of with and in on at by near next to under over above beside behind between into from is are it that this there very really nice pretty beautiful lovely cool cute little small tiny big large huge giant simple quick happy funny friendly good great image picture drawing painting sketch illustration scene landscape view one two three four five six seven eight nine ten couple pair few several many lots bunch group family flock herd up down out sitting standing looking me us please bob just little baby old bright colourful colorful warm calm peaceful quiet lying resting watching sleeping cosy cozy smiling cheerful sweet elegant lonely young proud shiny gentle'.split(' '));

// [words, what the place is made of]. `front` is where feet go.
const PLACES = [
  [/\b(?:under ?water|under the sea|under the ocean|ocean floor|coral reef|reef|deep sea|aquarium)\b/, 'reef'],
  [/\b(?:outer space|space|galaxy|cosmos|universe|nebula|milky way)\b/, 'space'],
  [/\b(?:beach|shore|seaside|coast|tropical island|island)\b/, 'beach'],
  [/\b(?:mountains?|alps|peaks?|summit)\b/, 'mountains'],
  [/\b(?:lake|pond)\b/, 'lake'],
  [/\b(?:sea|ocean|waves?|sailing|harbou?r)\b/, 'sea'],
  [/\b(?:forest|woods?|jungle|woodland)\b/, 'forest'],
  [/\b(?:city|town|skyline|street|rooftops?|downtown|skyscrapers?)\b/, 'city'],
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

/** The things a sentence names, with their number and colour. */
function subjects(t) {
  const words = t.split(/\s+/), found = [], used = new Set();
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
    // Numbers and colours stand before the thing: "two small red birds".
    let n = 0, colour = null;
    for (let k = i - 1; k >= Math.max(0, i - 5); k--) {
      if (found.some((f) => f.at === k) || ['and', 'with', 'in', 'on', 'under', 'by', 'at', 'near', 'over'].includes(words[k])) break;
      const c = C.read(words[k]);
      if (c && !colour && !['rose', 'sky', 'sea', 'gold'].includes(words[k])) [colour] = [c], used.add(k);
      else if (NUMBERS[words[k]]) n = Math.max(n, NUMBERS[words[k]]);
      else if (/^\d+$/.test(words[k])) n = Number(words[k]);
    }
    const plural = words[i + span - 1] !== hit.as && /s$|mice|men|geese|ren$/.test(words[i + span - 1]);
    found.push({ name: hit.name, as: hit.as, n: Math.min(12, n > 1 ? n : plural ? 3 : 1), colour, at: i });
    for (let k = i; k < i + span; k++) used.add(k);
    i += span - 1;
  }
  // "A cup of coffee" is one cup, "a portrait of a woman" one face.
  for (let i = found.length - 1; i > 0; i--) {
    const [a, b] = [found[i - 1], found[i]];
    if (words[a.at + 1] !== 'of' || b.at > a.at + 4) continue;
    if (a.name === 'portrait' && b.name === 'person') a.as = b.as;
    else if (a.name === 'vase' || a.name === 'bowl') ; // what is in it is drawn with it
    else if (a.name !== b.name) continue;
    found.splice(i, 1);
  }
  return { found, used };
}

/**
 * @returns { script, sure, missed } or null when no part of the wish is known.
 * `missed` are words that matter and that the scene cannot show; `sure` means there are none.
 */
function compose(wish, { seed = wish, alone: only = false, say = '' } = {}) {
  const t = ` ${String(wish).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/'s\b/g, '').replace(/\s+/g, ' ').trim()} `.trim();
  const rnd = random(`${seed}`), pick = (...a) => a[Math.floor(rnd() * a.length)], near = (v, d) => Math.round((v + (rnd() - 0.5) * 2 * d) * 10) / 10;
  let { found, used } = subjects(t);
  // "In a field of flowers" is where it is, not what it is about.
  if (found.length > 1 && /\b(?:in|on|through|among|between|with|by) (?:a |the |some )?(?:(?:field|meadow|garden|sea|lots|bed) (?:full )?of )?(?:\w+ )?(?:flowers|daisies|tulips|sunflowers|roses|poppies)\b/.test(t)) {
    const rest = found.filter((f) => !FLOWERY.has(f.name) || f.n === 1);
    if (rest.length) found = rest;
  }
  const flowery = /\b(?:flowers|daisies|tulips|sunflowers|roses|poppies)\b/.test(t);
  let left = t.split(/\s+/).map((w, i) => (used.has(i) ? '' : w)).join(' ');
  const take = (re) => { const hit = re.test(left); left = left.replace(new RegExp(re.source, 'g'), ' '); return hit; };
  const place = PLACES.find(([re]) => re.test(left))?.[1] || (flowery && found.length && !found.some((f) => FLOWERY.has(f.name) || STILL.has(f.name)) ? 'meadow' : undefined);
  const night = /\bmoon/.test(t), rainbow = take(/\brainbows?\b/), aurora = take(/\b(?:aurora|northern lights)\b/), fall = take(AUTUMN);
  const rain = /\b(?:rain|rainy|raining|storm|stormy)\b/.test(t), snowing = /\bsnow(?:y|ing)?\b/.test(t), fog = /\b(?:fog|foggy|mist|misty)\b/.test(t);
  let time = aurora ? 'night' : TIMES.find(([re]) => re.test(left))?.[1];
  for (const [re] of [...PLACES, ...TIMES]) take(re);
  if (found.some((f) => f.name === 'balloon')) take(/\bhot air\b/);
  if (found.some((f) => f.name === 'vase')) take(/\bflowers?\b/);
  if (found.some((f) => f.name === 'cake')) take(/\bbirthday\b/);
  if (found.some((f) => f.name === 'bowl')) take(/\bfruits?\b/);
  // The colour of the dress is the colour of whoever wears it.
  const worn = /(\w+) (?:dress|shirt|coat|jacket|sweater|jumper|t shirt)\b/.exec(left), who = found.find((f) => f.name === 'person');
  if (who && worn && C.read(worn[1])) {
    who.colour ||= C.read(worn[1]);
    take(new RegExp(`\\b(?:wearing )?(?:a |an )?${worn[0]}\\b`));
  }
  take(/\b(?:sun|sky|clouds?|river|road|path|water|trees?|flowers?)\b/);
  const missed = left.split(/\s+/).filter((w) => w && !PLAIN.has(w) && !C.read(w) && !/^\d+$/.test(w));
  if (!found.length && !place && !time && !fall && !rainbow) return null;

  const main = found[0], kind = main?.name;
  const where = place || (SPACE.has(kind) ? 'space' : SEA.has(kind) && kind !== 'crab' ? 'reef' : kind === 'boat' || kind === 'ship' || kind === 'lighthouse' ? 'sea' : kind === 'crab' || kind === 'palm' ? 'beach' : kind === 'cactus' ? 'desert' : kind === 'penguin' || kind === 'snowman' || kind === 'snowpine' || kind === 'christmastree' ? 'snow' : kind === 'lantern' ? 'city' : STILL.has(kind) || kind === 'portrait' ? 'still' : fall ? 'hills' : time === 'winter' ? 'snow' : 'hills');
  time ||= where === 'reef' ? 'underwater' : where === 'space' ? 'space' : where === 'snow' ? 'winter' : where === 'still' ? 'studio' : where === 'city' ? pick('dusk', 'day') : 'day';
  if (where === 'reef') time = 'underwater';
  if (where === 'space') time = 'space';
  const late = ['night', 'dusk'].includes(time), sunside = pick(18, 78), white = where === 'snow' || time === 'winter';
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
  const treeKind = fall ? 'autumn' : white ? 'snowpine' : pick('tree', 'oak');
  const make = {
    hills() { sky(); s.push(`hills ${near(62, 2)} ${fall ? '#c9a052 ' : ''}3 14${rnd() < 0.5 && !fall ? ' trees' : ''}`); if (!BUILT.has(kind) || rnd() < 0.6) s.push(`${/river/.test(t) ? 'river' : 'road'} ${sunside === 18 ? 72 : 30} 63 28${sunside === 18 ? ' left' : ''}`); back.push(`scatter ${fall ? 13 : 8} ${treeKind} 2 65 96 12 ${near(17, 2)}${fall ? ' orange gold rust' : ''}`); if (!fall) over.push(`flowers 92 ${late ? 14 : 34}`); },
    meadow() { sky(); s.push(`hills ${near(58, 2)} 3 12 trees`); back.push(`scatter 5 ${pick('blossom', 'tree')} 4 62 92 6 19`); over.push('meadow 80 90'); front = 91; },
    mountains() { sky(); s.push(`mountains ${near(62, 2)} ${pick('#6f7fae', '#7a7fb0', '#64789c')} 40 5`, `hills 68${white ? ' white' : ''} 2 6`); if (!main) s.push(`lake ${near(50, 6)} 80 ${near(62, 6)}`); back.push(`scatter 16 ${white ? 'snowpine' : fall ? 'autumn' : 'pine'} 0 69 100 5 15${fall ? ' orange gold rust' : ''}`); over.push(...(rnd() < 0.7 ? [`${white ? 'snowpine' : 'pine'} ${sunside === 18 ? 95 : 5} 99 ${near(56, 4)}`] : [])); },
    lake() { sky(); s.push(`mountains 58 #7a8ab4 26 5`, 'hills 63 3 6', `lake 50 78 86`); back.push(`scatter 10 ${treeKind === 'tree' ? 'pine' : treeKind} 0 64 100 4 15`); over.push('grass 96 60 7'); front = 95; },
    sea() { sky(); if (rnd() < 0.6) s.push(`mountains 60 ${pick('#7a86b4', '#8a7fb0')} 13 7 bare`); s.push('sea 60'); if (kind === 'lighthouse') s.push(`blob #6f6a76 -4 104 -2 86 14 80 34 82 46 90 54 104`); if (!late) back.push(`bird ${near(46, 6)} 26 5 white`, `bird ${near(56, 5)} 20 4 white flip`); front = 84; },
    beach() { sky(); s.push(`sea 56 ${pick('#2f9fc4', '#2f8fc4')}`, 'beach 79'); if (kind !== 'palm') over.push(`palm ${sunside === 18 ? 91 : 9} 94 72${sunside === 18 ? ' flip' : ''}`); back.push(`boat ${near(62, 8)} 65 12 white`); front = 94; },
    forest() { sky(); const k = fall ? 'autumn' : white ? 'snowpine' : /jungle/.test(t) ? 'palm' : 'pine'; s.push(`forest 66 30 ${k}`, 'fog 68'); back.push(`scatter 7 ${k === 'pine' ? 'oak' : k} 0 76 100 8 34${fall ? ' orange gold rust' : ''}`); over.push(`grass 95 70 6`, ...(white ? [] : ['mushroom 12 97 9 red', 'mushroom 16 98 6 red'])); front = 93; },
    city() { sky(); s.push(`city 82 ${late ? '#5b5f8f' : '#7f8db4'} 48 3`, `floor 84 ${late ? '#4d4a63' : '#c3c0c8'}`); if (kind !== 'lantern') over.push(`lantern ${sunside === 18 ? 90 : 10} 97 58`); front = 95; },
    desert() { s.push(`sky ${time}`); s.push(time === 'day' ? `sun ${sunside} 18 7` : late ? `moon ${sunside} 20 7` : `sun ${sunside === 18 ? 30 : 68} 47 7`); s.push('dunes 60'); if (kind !== 'cactus') back.push('cactus 14 82 26', 'cactus 84 76 17'); back.push('rock 74 90 7 #b98a5e', 'rock 22 94 5 #b98a5e'); front = 92; },
    snow() { time = ['day', 'studio'].includes(time) ? 'winter' : time; sky(); s.push(`mountains 58 #8fa3c8 26 5`, `forest 65 20 snowpine`, 'hills 70 white 2 5'); if (!BUILT.has(kind) && rnd() < 0.6) back.push(`cabin ${sunside === 18 ? 80 : 20} 79 20`); over.push(`snowpine ${sunside === 18 ? 4 : 96} 99 ${near(58, 4)}`, 'snow 120'); front = 93; },
    reef() { s.push('sky underwater', 'bubbles', 'ground 85'); back.push('scatter 8 rock 2 88 96 10 8 #6a7fa8', ...(kind === 'fish' ? [] : ['scatter 6 fish 8 18 84 38 9 orange yellow coral'])); s.push(...[6, 14, 88, 95].map((x) => `brush marker ${near(1.4, 0.3)} ${pick('#3fa57e', '#d9607c', '#e08a4a')} ${x} 90 ${x + 1.5} 78 ${x - 1} 68 ${x + 1} ${near(56, 6)}`)); front = kind === 'octopus' || kind === 'crab' ? 93 : 70; },
    space() { s.push('sky space', 'nebula', 'stars 220'); if (!SPACE.has(kind) || kind === 'rocket') back.push(`planet ${sunside} ${near(38, 5)} 24`, `moon ${100 - sunside} 18 4`); else back.push(`moon ${sunside} 20 6`, `rocket ${100 - sunside} 84 20 turn:28`); front = kind === 'rocket' ? 76 : 78; },
    still() { const c = pick(['#fbe3d0', '#f3b79c'], ['#d6e8e4', '#7fb3ac'], ['#e8def4', '#b49ad4'], ['#fdeec2', '#f2c46a']); s.push(`paper ${c[0]} ${c[1]}`, `glow 50 46 46 white`); if (kind !== 'heart' && kind !== 'star') s.push(`floor 80 ${c[1]}`); front = kind === 'portrait' ? 100 : kind === 'heart' || kind === 'star' ? 80 : 90; },
  };
  // On a screen or a sheet of paper: only what they asked for, no scenery.
  const bare = only && found.length > 0;
  if (bare) s.push('clear'), (back = []), (front = 97);
  else make[where]();
  s.push(...back);
  // Animals and people stand to one side of the light; what is asked for comes last, in front.
  const alone = found.length === 1 && main.n === 1;
  const spots = [];
  const count = found.reduce((n, f) => n + f.n, 0), crowd = count > 6 ? 0.42 : count > 3 ? 0.56 : count > 1 ? 0.74 : 1;
  let slot = 0;
  for (const f of found) {
    if (PLANTS.has(f.name) && f.n > 1) { spots.push([80, `scatter ${Math.max(9, f.n * 2)} ${f.name} 4 70 92 24 ${Math.round((SIZE[f.name] || 40) * 0.5)}`]); slot += 1; continue; }
    for (let k = 0; k < f.n; k++) {
      const flying = (!bare && AIR.has(f.name)) || (!bare && where === 'reef' && f.name !== 'octopus' && f.name !== 'crab') || (!bare && where === 'space' && !SPACE.has(f.name) && f.name !== 'person');
      const x = bare && alone ? 50 : alone ? (['still', 'space', 'reef'].includes(where) || BUILT.has(f.name) ? 50 : sunside === 18 ? 60 : 40) : 12 + (76 * (slot + 0.5)) / count;
      const size = Math.round((SIZE[f.name] || 44) * crowd * (BUILT.has(f.name) && !alone ? 0.72 : 1) * (0.94 + rnd() * 0.12) * (bare ? (alone ? 90 / (SIZE[f.name] || 44) / 1.06 : 1.5) : 1));
      const y = flying ? (alone ? 72 : near(48, 18)) : BUILT.has(f.name) ? front - (size > 54 ? 4 : 11) : front - (count > 3 && k % 2 ? 4 : 0);
      const extra = f.name === 'person' || f.name === 'portrait' ? ` ${['skin', 'light skin', 'tan skin', 'dark skin', 'fair skin'][Math.floor(rnd() * 5)]} ${pick('black', 'brown', 'auburn', 'blond')} hair` : '';
      const says = f.name === 'person' && /man|woman|boy|girl|child|kid/.test(f.as) ? f.as : f.name;
      const locks = f.name === 'portrait' ? (/woman|girl/.test(f.as) ? pick(' long', ' long', ' curly', ' bun') : pick(' short', ' short', ' curly')) : '';
      spots.push([y, `${says} ${near(x, alone ? 1 : 2)} ${y} ${size}${f.colour ? ` ${f.colour}` : ''}${locks}${extra}${x > 55 && !BUILT.has(f.name) && f.name !== 'portrait' && !(alone && SPACE.has(f.name)) ? ' flip' : ''}${f.name === 'rocket' && where === 'space' ? ' turn:22' : ''}`]);
      slot++;
    }
  }
  s.push(...spots.sort((a, b) => a[0] - b[0]).map((x) => x[1]));
  if (!bare) s.push(...over);
  if (say) s.push(`text 50 ${where === 'still' || bare ? 11 : 12} 9 "${say.replace(/["|\n]/g, '')}"${/still/.test(where) ? ' #3b2a3f' : ''}`);
  if (bare) return { script: s.join(' | '), sure: !missed.length, missed, subject: kind };
  if (rain) s.push('rain 90');
  if (snowing && where !== 'snow') s.push('snow 110');
  if (fog && where !== 'forest') s.push('fog 62');
  if (where === 'still' && kind === 'cake') s.push('confetti 60');
  return { script: s.join(' | '), sure: !missed.length && (!!found.length || !!place || !!time), missed, subject: kind || where };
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
    let k = 0;
    for (const f of what) for (let i = 0; i < Math.min(5, f.n); i++) items.push(`${f.as === f.name || CREATURES[f.name] ? f.name : f.as} ${free[k++ % free.length]} ${AIR.has(f.name) ? 26 + (k % 2) * 7 : 91} ${Math.round((SIZE[f.name] || 40) * (AIR.has(f.name) ? 0.42 : 0.62))}${f.colour ? ` ${f.colour}` : ''}`);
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

module.exports = { compose, alter, subjects, PLACES };
