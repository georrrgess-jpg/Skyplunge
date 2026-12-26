'use strict';
// The world a topic lives in: its paper, its colours, what stands quietly behind the
// picture, and the shape of things in it. The words of an explanation choose the world, so
// that a volcano and a heartbeat do not look alike; a seed from its title varies the rest.
const { Paint } = require('./paint');
const { later } = require('../later');
const { mix, contrast } = require('./theme');
const { widthOf } = require('./text');

// The first words count most, so the narrow ones stand first. Each hit in the title counts three times.
const TOPIC = {
  space: 'space|planets?|stars?|galax\\w+|black holes?|orbits?|moons?|lunar|solar system|universe|cosm\\w+|rockets?|astronom\\w+|telescopes?|comets?|eclipses?|gravity|big bang|mars|jupiter|saturn|nebula|supernova|satellites?|astronauts?|spacecraft|event horizon|singularity',
  sea: 'oceans?|seas?|tides?|fish|whales?|coral|reefs?|submarines?|waves? of the sea|marine|underwater|sharks?|tsunamis?|currents? of|beaches|coast|sailing|octopus',
  body: 'heart|blood|brain|lungs?|bod(?:y|ies)|sleep|vaccin\\w*|virus\\w*|immun\\w*|antibod\\w*|cells? divide|organs?|muscles?|bones?|skin|teeth|tooth|eyes?|ears?|kidneys?|liver|digest\\w*|stomach|hormones?|insulin|diabetes|cancer|medicine|medical|disease|nerves?|neurons?|breath\\w*|health|pain|allerg\\w*|antibiotics?|pregnan\\w*|dna|genes?|genetic\\w*|dream\\w*|memory works',
  earth: 'volcan\\w*|earthquakes?|tectonic\\w*|plates?|mantle|magma|lava|rocks?|mountains?|glaciers?|weather|clouds?|rain\\w*|storms?|hurricanes?|tornado\\w*|climate|water cycle|rivers?|erosion|desert|seasons?|lightning|wind blows|atmosphere|geolog\\w*|earth|ice age|snow|fossils?|crust',
  nature: 'plants?|photosynthesis|lea(?:f|ves)|trees?|flowers?|forests?|animals?|bees?|birds?|insects?|butterfl\\w*|seeds?|evolution|ecosystems?|food chain|species|dinosaurs?|cell|cells|bacteria|fungi|mushrooms?|pollinat\\w*|biology|garden\\w*|soil|migration of birds|photosynthetic|nature|farming',
  food: 'bread|bak\\w+|cook\\w*|food|dough|yeast|recipes?|coffee|tea|chocolate|cheese|wine|beer|pizza|pasta|kitchen|restaurants?|eat\\w*|sugar rush|ferment\\w*|soup|eggs?|meals?|caffeine',
  music: 'music|guitars?|pianos?|songs?|sounds?|violin|instruments?|melod\\w+|rhythm|concert|paint(?:ing|ers?)|art|artists?|theat(?:re|er)|dance|film|cinema|movies?|poet\\w*|novels?|photograph\\w*|orchestra|chords?|drums?|sculpture|renaissance art|design',
  sport: 'sports?|football|soccer|tennis|basketball|olympic\\w*|games?|race|racing|marathon|cycling|swimming|athletes?|offside|tournament|training plan|gym|baseball|cricket|golf|formula 1|poker|ski\\w*',
  law: 'laws?|bill becomes|congress|parliament|senate|constitution|elections?|vot(?:e|es|ing)|courts?|justice|governments?|democra\\w+|presidents?|rights|jury|judges?|treat(?:y|ies)|united nations|european union|supreme court|citizen\\w*|politic\\w*|legislat\\w*',
  history: 'rome|roman|romans|empires?|wars?|histor\\w+|ancient|medieval|middle ages|revolution|kings?|queens?|egypt\\w*|pharaohs?|pyramids?|vikings?|greek|greece|colon\\w+|dynasty|knights?|castles?|crusades?|world war|cold war|napoleon|silk road|black death|renaissance|century|centuries|civili[sz]ations?|samurai|aztecs?|maya|ottoman',
  money: 'money|interest|compound|invest\\w*|stocks?|markets?|econom\\w+|supply|demand|prices?|inflation|banks?|loans?|mortgages?|tax\\w*|budgets?|sav(?:e|ing|ings)|business|profit\\w*|sales|marketing|startups?|companies|company|currency|bitcoin|crypto\\w*|debt|pension|insurance|trade|accounting|finance|financial|gdp|recession|credit|customers?|revenue',
  tech: 'computers?|internet|dns|software|code|program\\w*|algorithms?|ai|artificial intelligence|machine learning|neural networks?|servers?|networks?|websites?|web|browsers?|apps?|databases?|encrypt\\w*|passwords?|blockchain|wi-?fi|bluetooth|chips?|processors?|cpu|gpu|phones?|data|cloud computing|the cloud|cloud|robots?|git|api|http\\w*|vpn|email|llms?|chatbots?|language models?|search engines?|cyber\\w*|hackers?|qr codes?|gps|programming|python|javascript|kubernetes|docker',
  machines: 'engines?|motors?|heat pumps?|pumps?|cars?|machines?|bridges?|turbines?|planes? fl\\w+|planes?|airplanes?|aircraft|wings?|jets?|trains?|bicycles?|gears?|fridges?|refrigerators?|batter(?:y|ies)|solar panels?|power plants?|nuclear|elevators?|lifts?|clocks?|locks?|pistons?|engineer\\w*|factory|factories|manufactur\\w*|dams?|cranes?|ships? float|toilets?|air condition\\w*|microwaves?|electric cars?|3d print\\w*|washing machines?|thermostat|boilers?|cement|concrete|skyscrapers?|windmills?|steam',
  science: 'atoms?|chemi\\w+|molecul\\w+|reactions?|acids?|electrons?|quantum|physics|energy|magnet\\w*|light|lasers?|electricity|radioactiv\\w*|relativity|heat|temperature|forces?|newton\\w*|elements?|periodic table|experiments?|gases|pressure|friction|rainbows?|colou?rs?|entropy|soap|rust|glass|crystals?|batteries work',
  maths: 'math\\w*|equations?|algebra|geometry|calculus|numbers?|fractions?|pythagor\\w*|theorem|probabilit\\w*|statistic\\w*|triangles?|circles?|derivatives?|integrals?|matri(?:x|ces)|vectors?|prime|percent\\w*|logarithms?|functions?|graphs?|pi|bayes\\w*|average|chess|checkmate|elo|standard deviation|quadratic',
};
const ALIAS = {
  universe: 'space', astronomy: 'space', ocean: 'sea', water: 'sea', medicine: 'body', health: 'body', weather: 'earth', geology: 'earth', geography: 'earth', biology: 'nature', life: 'nature', plants: 'nature', cooking: 'food', kitchen: 'food', arts: 'music', art: 'music', games: 'sport', politics: 'law', society: 'law', government: 'law', ancient: 'history', war: 'history', business: 'money', finance: 'money', economy: 'money',
  technology: 'tech', computing: 'tech', computer: 'tech', engineering: 'machines', machine: 'machines', mechanics: 'machines', chemistry: 'science', physics: 'science', math: 'maths', plain: 'neutral', none: 'neutral', simple: 'neutral',
};
const rules = later(() => Object.entries(TOPIC).map(([name, re]) => [name, new RegExp(`(?<![\\p{L}\\p{N}])(?:${re})(?![\\p{L}\\p{N}])`, 'giu')]));

/** @returns the name of a world that was asked for in a word, or null */
const worldFor = (word) => {
  const w = String(word || '').toLowerCase().replace(/^@/, '');
  return LOOK[w] ? w : ALIAS[w] || (/s$/.test(w) ? ALIAS[w.slice(0, -1)] : null) || null;
};

/** @param title counts most  @param more other words of the topic  @param least how sure it must be, 1 for a single word in the text */
function worldOf(title, more = '', least = 3) {
  let best = 'neutral', most = 0;
  const hits = (s, re) => new Set((String(s).match(re) || []).map((m) => m.toLowerCase())).size;
  for (const [name, re] of rules()) {
    const n = hits(title, re) * 3 + Math.min(5, hits(more, re));
    if (n > most) (most = n), (best = name);
  }
  return most >= least ? best : 'neutral';
}

// paper and ink, light then dark; tone: what all colours lean towards, and how far; order: which hue leads.
// node: 'disc' for a picture that stands free with its name under it, 'card' for a plate that holds both.
// night: it is dark there, on light boards as well.
const LOOK = {
  neutral: { paper: ['#ffffff', '#14151e'], ink: ['#231a3b', '#f4f3f8'], node: 'disc' },
  space: { night: true, paper: ['#edf0fd', '#0a0f26'], ink: ['#1a1f4d', '#eef1ff'], tone: ['#4b57d6', 0.12], order: ['violet', 'blue', 'gold', 'teal', 'pink', 'coral', 'green', 'red'], node: 'disc' },
  sea: { paper: ['#e4f5f8', '#06202e'], ink: ['#0b3546', '#e6f7fb'], tone: ['#0a87a8', 0.14], order: ['blue', 'coral', 'teal', 'gold', 'violet', 'pink', 'green', 'red'], node: 'disc' },
  body: { paper: ['#fdf1ee', '#24121a'], ink: ['#4a1626', '#fdeef0'], tone: ['#d6455d', 0.1], order: ['red', 'blue', 'violet', 'coral', 'teal', 'pink', 'gold', 'green'], node: 'disc' },
  earth: { paper: ['#eef3ee', '#141d22'], ink: ['#26332f', '#eef4f1'], tone: ['#8a6a48', 0.14], order: ['coral', 'blue', 'gold', 'teal', 'red', 'green', 'violet', 'pink'], node: 'disc' },
  nature: { paper: ['#f3f8e9', '#0f1d17'], ink: ['#1f3a22', '#edf7ea'], tone: ['#5c8f2c', 0.14], order: ['green', 'gold', 'teal', 'coral', 'blue', 'pink', 'violet', 'red'], node: 'disc' },
  food: { paper: ['#fff6e6', '#251a13'], ink: ['#4b2a14', '#fdf2e2'], tone: ['#d07a28', 0.16], order: ['coral', 'gold', 'green', 'red', 'teal', 'violet', 'pink', 'blue'], node: 'disc' },
  music: { paper: ['#fdf1f8', '#1f1226'], ink: ['#431541', '#fbeefa'], tone: ['#b0379a', 0.1], order: ['pink', 'violet', 'gold', 'teal', 'coral', 'blue', 'green', 'red'], node: 'disc' },
  sport: { paper: ['#edf7ea', '#12211a'], ink: ['#17351f', '#ecf8ec'], tone: ['#2f9a4b', 0.08], order: ['green', 'coral', 'blue', 'gold', 'violet', 'pink', 'teal', 'red'], node: 'disc' },
  law: { paper: ['#f5f2ec', '#171a26'], ink: ['#22263f', '#f1efe9'], tone: ['#44507e', 0.16], order: ['blue', 'gold', 'red', 'teal', 'violet', 'coral', 'green', 'pink'], node: 'disc' },
  history: { paper: ['#f8eed8', '#251b11'], ink: ['#45290f', '#f8ecd6'], tone: ['#96602a', 0.3], order: ['coral', 'gold', 'teal', 'red', 'blue', 'green', 'violet', 'pink'], node: 'disc' },
  money: { paper: ['#eff7f0', '#0e1e18'], ink: ['#123a2b', '#eaf7ef'], tone: ['#1d8a5e', 0.14], order: ['teal', 'gold', 'blue', 'coral', 'green', 'violet', 'pink', 'red'], node: 'disc' },
  tech: { paper: ['#eaf4f7', '#0a171d'], ink: ['#0d2f3d', '#e6f6fa'], tone: ['#0f95b5', 0.12], order: ['teal', 'violet', 'blue', 'coral', 'pink', 'gold', 'green', 'red'], node: 'disc' },
  machines: { paper: ['#e8eff8', '#0e2744'], ink: ['#12315a', '#eaf3ff'], tone: ['#2b62ab', 0.12], order: ['blue', 'coral', 'teal', 'gold', 'violet', 'red', 'green', 'pink'], node: 'disc' },
  science: { paper: ['#f4f1fd', '#181433'], ink: ['#2c1f5e', '#f1eeff'], tone: ['#6a4be0', 0.1], order: ['violet', 'teal', 'coral', 'blue', 'gold', 'pink', 'green', 'red'], node: 'disc' },
  maths: { paper: ['#fbfbf5', '#17281f'], ink: ['#1f2c4d', '#f2f6ec'], tone: ['#3a56a8', 0.08], order: ['blue', 'red', 'gold', 'green', 'violet', 'teal', 'coral', 'pink'], node: 'disc' },
};
const NAMES = Object.keys(LOOK);

/** Numbers that look like chance but are the same each time. */
function chance(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let v = Math.imul(a ^ (a >>> 15), 1 | a);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

/** A colour that stays quiet on the paper: words that lie on it lose next to nothing. */
const LOUD = 1.24;
function hush(t, c, k = 1) {
  let share = 0.6 * k;
  while (share > 0.01 && contrast(mix(t.paper, c, share), t.paper) > 1 + (LOUD - 1) * k) share *= 0.88;
  return mix(t.paper, c, share);
}

/** The box around a shape of the scenery, roughly. A turned one is taken as it was before. */
function reach(e) {
  if (e.t === 'circle') return [e.x - e.r, e.y - e.r, e.x + e.r, e.y + e.r];
  if (e.t === 'rect') return [e.x, e.y, e.x + e.w, e.y + e.h];
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  let x = 0, y = 0;
  const at = (u, v) => ((box[0] = Math.min(box[0], u)), (box[1] = Math.min(box[1], v)), (box[2] = Math.max(box[2], u)), (box[3] = Math.max(box[3], v)));
  for (const [, c, rest] of String(e.d || '').matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const v = (rest.match(/-?\d*\.?\d+/g) || []).map(Number), own = c === c.toLowerCase(), kind = c.toUpperCase(), size = { H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7 }[kind] || 2;
    for (let i = 0; i + size <= v.length; i += size) {
      const [dx, dy] = own ? [x, y] : [0, 0];
      if (kind === 'H') x = v[i] + dx;
      else if (kind === 'V') y = v[i] + dy;
      else {
        if (kind !== 'A') for (let j = 0; j < size; j += 2) at(v[i + j] + dx, v[i + j + 1] + dy);
        else at(v[i + 5] + dx, v[i + 6] + dy - v[i + 1]), at(v[i + 5] + dx, v[i + 6] + dy + v[i + 1]);
        [x, y] = [v[i + size - 2] + dx, v[i + size - 1] + dy];
      }
      at(x, y);
    }
  }
  return box;
}

/** Draws what stands behind, as one item that nothing points at. @param over what else will stand on it, so that it keeps away from its words */
function scenery(scene, { w, h, seed = 1, i = 0, over = [] }) {
  const t = scene.theme, draw = require('./backdrop').BACK[t.world];
  if (!draw) return;
  const p = new Paint(scene), r = chance(seed), [x, y, z] = t.order.map((c) => t.colour(c));
  const tone = LOOK[t.world]?.tone?.[0] ?? t.order[0];
  draw(p, { W: w, H: h, a: hush(t, tone), b: hush(t, x, 0.75), c: hush(t, i % 2 ? y : z, 0.6), r, t, i });
  // What would lie behind words steps back, so that they stand on calm paper.
  const said = scene.items.concat(over).flatMap((it) => (it.turn ? [] : it.els.filter((e) => e && e.t === 'text').map((e) => { const long = widthOf(e.v, e.s, e.b), x0 = (it.x || 0) + e.x - (e.a === 'middle' ? long / 2 : e.a === 'end' ? long : 0), y0 = (it.y || 0) + e.y; return [x0 - 8, y0 - e.s * 0.8, x0 + long + 8, y0 + e.s * 0.8]; })));
  const calm = (e, k, x0, y0) => {
    if (e.t === 'g') return e.els.forEach((q) => calm(q, k * (e.k || 1), x0 + e.x * k, y0 + e.y * k));
    const box = reach(e).map((v, j) => v * k + (j % 2 ? y0 : x0));
    if (said.some((s) => s[0] < box[2] && box[0] < s[2] && s[1] < box[3] && box[1] < s[3])) for (const key of ['fill', 'stroke']) if (/^#/.test(e[key] || '')) e[key] = mix(t.paper, e[key], 0.35);
  };
  p.els.forEach((e) => calm(e, 1, 0, 0));
  scene.item('back', {}, p.els);
}

module.exports = { worldOf, worldFor, scenery, reach, chance, hush, LOOK, NAMES, LOUD };
