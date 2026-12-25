'use strict';
// The world a topic lives in: its paper, its colours, what stands quietly behind the
// picture, and the shape of things in it. The words of an explanation choose the world, so
// that a volcano and a heartbeat do not look alike; a seed from its title varies the rest.
const { Paint, oval } = require('./paint');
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
// node: 'disc' for a round picture with its name under it, 'card' for a plate that holds both.
const LOOK = {
  neutral: { paper: ['#ffffff', '#14151e'], ink: ['#231a3b', '#f4f3f8'], node: 'card', plate: 'round', line: 'solid', badge: 'disc' },
  space: { paper: ['#edf0fd', '#0a0f26'], ink: ['#1a1f4d', '#eef1ff'], tone: ['#4b57d6', 0.12], order: ['violet', 'blue', 'gold', 'teal', 'pink', 'coral', 'green', 'red'], node: 'disc', plate: 'orb', line: 'orbit', badge: 'planet' },
  sea: { paper: ['#e4f5f8', '#06202e'], ink: ['#0b3546', '#e6f7fb'], tone: ['#0a87a8', 0.14], order: ['blue', 'coral', 'teal', 'gold', 'violet', 'pink', 'green', 'red'], node: 'disc', plate: 'bubble', line: 'current', badge: 'drop' },
  body: { paper: ['#fdf1ee', '#24121a'], ink: ['#4a1626', '#fdeef0'], tone: ['#d6455d', 0.1], order: ['red', 'blue', 'violet', 'coral', 'teal', 'pink', 'gold', 'green'], node: 'disc', plate: 'cell', line: 'vessel', badge: 'cell' },
  earth: { paper: ['#eef3ee', '#141d22'], ink: ['#26332f', '#eef4f1'], tone: ['#8a6a48', 0.14], order: ['coral', 'blue', 'gold', 'teal', 'red', 'green', 'violet', 'pink'], node: 'card', plate: 'strata', line: 'solid', badge: 'peak' },
  nature: { paper: ['#f3f8e9', '#0f1d17'], ink: ['#1f3a22', '#edf7ea'], tone: ['#5c8f2c', 0.14], order: ['green', 'gold', 'teal', 'coral', 'blue', 'pink', 'violet', 'red'], node: 'disc', plate: 'leaf', line: 'vine', badge: 'leaf' },
  food: { paper: ['#fff6e6', '#251a13'], ink: ['#4b2a14', '#fdf2e2'], tone: ['#d07a28', 0.16], order: ['coral', 'gold', 'green', 'red', 'teal', 'violet', 'pink', 'blue'], node: 'disc', plate: 'dish', line: 'crumbs', badge: 'cookie' },
  music: { paper: ['#fdf1f8', '#1f1226'], ink: ['#431541', '#fbeefa'], tone: ['#b0379a', 0.1], order: ['pink', 'violet', 'gold', 'teal', 'coral', 'blue', 'green', 'red'], node: 'card', plate: 'photo', line: 'solid', badge: 'record' },
  sport: { paper: ['#edf7ea', '#12211a'], ink: ['#17351f', '#ecf8ec'], tone: ['#2f9a4b', 0.08], order: ['green', 'coral', 'blue', 'gold', 'violet', 'pink', 'teal', 'red'], node: 'card', plate: 'jersey', line: 'dashes', badge: 'shield' },
  law: { paper: ['#f5f2ec', '#171a26'], ink: ['#22263f', '#f1efe9'], tone: ['#44507e', 0.16], order: ['blue', 'gold', 'red', 'teal', 'violet', 'coral', 'green', 'pink'], node: 'card', plate: 'plaque', line: 'solid', badge: 'seal' },
  history: { paper: ['#f8eed8', '#251b11'], ink: ['#45290f', '#f8ecd6'], tone: ['#96602a', 0.3], order: ['coral', 'gold', 'teal', 'red', 'blue', 'green', 'violet', 'pink'], node: 'card', plate: 'parchment', line: 'route', badge: 'wax' },
  money: { paper: ['#eff7f0', '#0e1e18'], ink: ['#123a2b', '#eaf7ef'], tone: ['#1d8a5e', 0.14], order: ['teal', 'gold', 'blue', 'coral', 'green', 'violet', 'pink', 'red'], node: 'card', plate: 'ticket', line: 'solid', badge: 'coin' },
  tech: { paper: ['#eaf4f7', '#0a171d'], ink: ['#0d2f3d', '#e6f6fa'], tone: ['#0f95b5', 0.12], order: ['teal', 'violet', 'blue', 'coral', 'pink', 'gold', 'green', 'red'], node: 'card', plate: 'chip', line: 'circuit', badge: 'square' },
  machines: { paper: ['#e8eff8', '#0e2744'], ink: ['#12315a', '#eaf3ff'], tone: ['#2b62ab', 0.12], order: ['blue', 'coral', 'teal', 'gold', 'violet', 'red', 'green', 'pink'], node: 'card', plate: 'blueprint', line: 'pipe', badge: 'nut' },
  science: { paper: ['#f4f1fd', '#181433'], ink: ['#2c1f5e', '#f1eeff'], tone: ['#6a4be0', 0.1], order: ['violet', 'teal', 'coral', 'blue', 'gold', 'pink', 'green', 'red'], node: 'disc', plate: 'hexagon', line: 'bond', badge: 'hexagon' },
  maths: { paper: ['#fbfbf5', '#17281f'], ink: ['#1f2c4d', '#f2f6ec'], tone: ['#3a56a8', 0.08], order: ['blue', 'red', 'gold', 'green', 'violet', 'teal', 'coral', 'pink'], node: 'card', plate: 'note', line: 'solid', badge: 'square' },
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

const n = (v) => v.toFixed(1);
const wavy = (y, high, long, from, w, shift = 0) => {
  let d = `M${from} ${n(y)}`;
  for (let x = from, up = 1; x < from + w; x += long, up = -up) d += `q${n(long / 2)} ${n(-high * up + shift)} ${n(long)} 0`;
  return d;
};
const LEAF = 'M0 0C-26 -22 -26 -62 0 -92C26 -62 26 -22 0 0Z';

// What stands behind. W and H are the page; a, b and c are quiet colours; r gives chance; i is the scene.
const SCENERY = {
  space(p, { W, H, a, b, c, r, t, i }) {
    const x = W * (0.72 + r() * 0.2), big = 190 + r() * 60;
    p.c(x, H + big * 0.52, big, a).c(x, H + big * 0.52, big * 0.93, b).q(oval(x - big * 0.3, H + 6, big * 0.24, 16), a);
    p.l(`M${n(x - big * 1.5)} ${n(H - 2)}C${n(x - big)} ${n(H - 120)} ${n(x + big * 0.7)} ${n(H - 150)} ${n(x + big * 1.4)} ${n(H - 90)}`, a, 2.4, undefined, '2 9');
    p.c(70 + r() * 60, H - 40, 26, c).c(62 + r() * 60, H - 46, 5, b);
    for (let k = 0; k < 74; k++) p.c(r() * W, r() * H, 0.6 + r() * 1.1, t.dark ? mix(t.paper, '#ffffff', 0.3 + r() * 0.5) : mix(t.paper, '#5661c9', 0.25 + r() * 0.3));
    const s = [[W - 250, 24], [W - 196, 46], [W - 150, 30], [W - 104, 62], [W - 52, 44]];
    p.l(`M${s.map((q) => q.join(' ')).join('L')}`, b, 1.6);
    s.forEach(([u, v]) => p.c(u, v + (i % 2) * 2, 2.6, t.dark ? '#8f9be8' : '#9aa4ea'));
  },
  sea(p, { W, H, a, b, c, r }) {
    p.q(`${wavy(H - 66, 16, 96, -40 - r() * 60, W + 200)}V${H}H-40Z`, a).q(`${wavy(H - 38, 13, 74, -20 - r() * 60, W + 200)}V${H}H-40Z`, b).q(`${wavy(H - 16, 9, 60, -50, W + 200)}V${H}H-50Z`, c);
    for (let k = 0; k < 9; k++) p.o(30 + r() * (W - 60), 130 + r() * (H - 220), 4 + r() * 11, a, 1.8);
    p.q(`M${W - 70} ${H}C${W - 88} ${H - 40} ${W - 60} ${H - 66} ${W - 74} ${H - 104}C${W - 46} ${H - 70} ${W - 54} ${H - 40} ${W - 50} ${H}Z`, b).q(`M${W - 40} ${H}C${W - 52} ${H - 30} ${W - 26} ${H - 48} ${W - 34} ${H - 78}C${W - 10} ${H - 50} ${W - 22} ${H - 26} ${W - 20} ${H}Z`, a);
    p.l(`M${W - 210} 26C${W - 150} 44 ${W - 90} 12 ${W - 24} 34`, a, 3).l(`M${W - 170} 48C${W - 120} 62 ${W - 80} 38 ${W - 40} 52`, b, 3);
  },
  body(p, { W, H, a, b, c, r }) {
    const y = H - 40 - r() * 20;
    p.l(`M-20 ${n(y)}C120 ${n(y - 60)} 220 ${n(y + 40)} 380 ${n(y + 14)}S660 ${n(y - 30)} ${W + 20} ${n(y + 6)}`, a, 26).l(`M-20 ${n(y)}C120 ${n(y - 60)} 220 ${n(y + 40)} 380 ${n(y + 14)}S660 ${n(y - 30)} ${W + 20} ${n(y + 6)}`, b, 14);
    p.l(`M${W + 10} 120C${W - 60} 110 ${W - 50} 60 ${W - 120} 44S${W - 190} -10 ${W - 210} -20M${W - 84} 54C${W - 60} 30 ${W - 70} 10 ${W - 50} -10M${W - 56} 92C${W - 30} 80 ${W - 28} 50 ${W + 10} 44`, a, 7);
    for (let k = 0; k < 10; k++) {
      const x = r() * W, v = k < 5 ? H - 20 - r() * 40 : 100 + r() * (H - 200), q = 6 + r() * 9;
      p.q(oval(x, v, q * 1.25, q), c).q(oval(x, v, q * 0.6, q * 0.42), a);
    }
  },
  earth(p, { W, H, a, b, c, r }) {
    const m = (x, w, h) => `M${n(x - w)} ${H}L${n(x - w * 0.42)} ${n(H - h * 0.62)}L${n(x - w * 0.24)} ${n(H - h * 0.55)}L${n(x)} ${n(H - h)}L${n(x + w * 0.3)} ${n(H - h * 0.54)}L${n(x + w * 0.46)} ${n(H - h * 0.6)}L${n(x + w)} ${H}Z`;
    const x = 120 + r() * 140;
    p.q(m(x, 250, 104), a).q(m(W - 160 - r() * 80, 300, 128), a).q(m(x + 330, 260, 70), b).q(m(W - 20, 220, 76), b);
    for (let k = 0; k < 4; k++) p.l(`M${n(W - 250 + k * 34)} -8C${n(W - 230 + k * 30)} ${30 - k * 4} ${n(W - 120 + k * 16)} ${26 - k * 3} ${W + 8} ${84 - k * 22}`, k % 2 ? c : a, 2);
    p.q(`${wavy(H - 8, 7, 120, -30, W + 200)}V${H}H-30Z`, c);
  },
  nature(p, { W, H, a, b, c, r }) {
    p.q(`M0 ${H}V${H - 40}C180 ${H - 86} 330 ${H - 20} 520 ${H - 44}S820 ${H - 78} ${W} ${H - 36}V${H}Z`, a).q(`M0 ${H}V${H - 14}C220 ${H - 44} 420 ${H - 2} 620 ${H - 20}S880 ${H - 30} ${W} ${H - 12}V${H}Z`, b);
    const spray = (x, y, turn, k) => p.g(x, y, k, turn, () => [-62, -34, -8, 20, 48].forEach((g, j) => p.g(0, 0, 1, g, () => p.q(LEAF, j % 2 ? a : b))));
    spray(W + 6, -6, 214, 1.05 + r() * 0.3);
    spray(-6, H + 8, 38 + r() * 14, 1);
    spray(W + 4, H + 10, -40, 0.8);
    for (let k = 0; k < 7; k++) p.c(W * r(), 100 + r() * (H - 190), 2 + r() * 3, c);
  },
  food(p, { W, H, a, b, c, r }) {
    for (let x = 0; x < W; x += 48) p.R(x, H - 36, 24, 18, 0, a).R(x + 24, H - 18, 24, 18, 0, a).R(x + 24, H - 36, 24, 18, 0, b).R(x, H - 18, 24, 18, 0, c);
    p.l(`M0 ${H - 37}H${W}`, a, 2);
    p.g(W - 66, 26, 1, 28, () => { p.l('M0 70V-10', a, 5); for (let k = 0; k < 5; k++) p.g(0, 34 - k * 14, 0.24, -34, () => p.q(LEAF, a)).g(0, 34 - k * 14, 0.24, 34, () => p.q(LEAF, b)); });
    for (let k = 0; k < 26; k++) p.c(r() * W, 96 + r() * (H - 160), 1 + r() * 2, k % 2 ? a : c);
  },
  music(p, { W, H, a, b, c, r }) {
    const y = H - 62;
    for (let k = 0; k < 5; k++) p.l(`M-10 ${y + k * 11}C240 ${y - 34 + k * 11} 420 ${y + 34 + k * 11} 640 ${y + 6 + k * 11}S880 ${y - 20 + k * 11} ${W + 10} ${y + k * 11}`, a, 1.8);
    [0.08, 0.3, 0.52, 0.78, 0.93].forEach((u, k) => { const x = W * u + r() * 24, v = H - 34 - (k % 3) * 11; p.g(x, v, 1, -18, () => p.E(0, 0, 10, 7.5, b)).l(`M${n(x + 9)} ${n(v - 3)}V${n(v - 38)}${k % 2 ? 'q12 6 9 18' : ''}`, b, 3); });
    p.c(W - 30, 10, 92, b).c(W - 30, 10, 70, c).c(W - 30, 10, 48, b).c(W - 30, 10, 16, a);
  },
  sport(p, { W, H, a, b, r }) {
    for (let k = 0; k < 8; k += 2) p.R((k * W) / 8, 0, W / 8, H, 0, mix(p.scene.theme.paper, a, 0.42));
    p.o(W / 2, H + 40, 170, a, 4).l(`M0 ${H - 6}H${W}`, a, 4).l(`M${W - 170} -6V70H${W + 6}M${W - 92} -6V34H${W + 6}`, a, 4).c(W / 2, H - 6, 6, a);
    p.l(`M-6 ${H - 90}H86V${H + 6}`, a, 4).c(30 + r() * 30, H - 40, 4, b);
  },
  law(p, { W, H, a, b, c }) {
    for (const x of [-20, W - 78]) {
      p.R(x, 86, 98, 14, 2, a).R(x + 8, 100, 82, H - 134, 0, b).R(x, H - 34, 98, 34, 2, a);
      for (let k = 0; k < 4; k++) p.R(x + 17 + k * 19, 104, 7, H - 142, 3, c);
    }
    p.l(`M96 ${H - 16}H${W - 96}`, a, 3).l(`M96 ${H - 9}H${W - 96}`, b, 1.6);
  },
  history(p, { W, H, a, b, c, r }) {
    p.q(`M0 0H${W}V9C${W * 0.7} 16 ${W * 0.4} 4 0 13Z`, a).q(`M0 ${H}H${W}V${H - 10}C${W * 0.7} ${H - 18} ${W * 0.35} ${H - 5} 0 ${H - 14}Z`, a).q(`M0 0H9C16 ${H * 0.4} 5 ${H * 0.7} 12 ${H}H0Z`, a).q(`M${W} 0H${W - 9}C${W - 16} ${H * 0.4} ${W - 5} ${H * 0.7} ${W - 12} ${H}H${W}Z`, a);
    // The coast of an old map.
    const y0 = 150 + r() * 60;
    [0, 8, 16].forEach((d, k) => p.l(`M${W + 10} ${n(y0 + d)}c-40 16 -30 40 -62 46s-34 30 -14 52 -26 40 -8 66 40 22 34 52 30 30 50 30`, k ? c : a, k ? 1.4 : 2.4));
    p.l(`M-10 ${n(H - 150)}c34 6 26 34 48 44s8 34 26 44 10 40 30 66`, a, 2.4).l(`M-10 ${n(H - 138)}c26 6 20 30 40 40s8 34 24 42 8 34 24 60`, c, 1.4);
    const x = W - 84, y = 60;
    p.o(x, y, 40, a, 2.4).o(x, y, 33, b, 1.6);
    for (let k = 0; k < 8; k++) p.g(x, y, k % 2 ? 0.62 : 1, k * 45, () => p.q('M0 -44L6 -7H-6Z', a).q('M0 -44L6 -7H0Z', b));
    p.l(`M30 ${H - 30}c60 -26 120 14 190 -6s130 -22 200 2 150 12 240 -8 160 -10 270 4`, b, 2.2, undefined, '9 8');
  },
  money(p, { W, H, a, b, c, r }) {
    const rose = (x, y, R, k) => { for (let g = 0; g < k; g++) p.g(x, y, 1, (g * 180) / k, () => p.l(oval(0, 0, R, R * 0.42), g % 2 ? a : b, 1.5)); };
    rose(W - 40, 30, 112, 9);
    rose(20, H - 10, 90, 8);
    for (let k = 0; k < 6; k++) p.l(wavy(H - 34 + k * 6, 14, 60 + r() * 2, 120, W - 130), k % 2 ? a : c, 1.4);
  },
  tech(p, { W, H, a, b, c, r }) {
    const trace = (x, y, s, v) => { const l = 60 + r() * 90, d = 14 + r() * 26; p.l(`M${n(x)} ${n(y)}h${n(s * l)}l${n(s * d)} ${n(v * d)}h${n(s * (30 + r() * 80))}`, a, 1.6).c(x + s * 2, y, 3.2, b); };
    for (let k = 0; k < 4; k++) trace(14 + r() * 20, H - 14 - k * 13, 1, -1), trace(W - 14 - r() * 20, H - 14 - k * 13, -1, -1);
    for (let k = 0; k < 3; k++) trace(W - 10 - r() * 10, 16 + k * 15, -1, 1);
    for (let x = 30; x < W; x += 36) for (let y = 104; y < H - 70; y += 36) p.c(x, y, 1.1, c);
  },
  machines(p, { W, H, a, b, r }) {
    let d = '', e = '';
    for (let x = 0; x <= W; x += 24) (x % 120 ? (d += `M${x} 0V${H}`) : (e += `M${x} 0V${H}`));
    for (let y = 0; y <= H; y += 24) (y % 120 ? (d += `M0 ${y}H${W}`) : (e += `M0 ${y}H${W}`));
    p.l(d, mix(p.scene.theme.paper, a, 0.35), 1).l(e, mix(p.scene.theme.paper, a, 0.7), 1.2);
    const { shapes } = require('./pics-things');
    p.g(W - 26, 22, 1, r() * 40, () => p.l(shapes.GEAR(74, 92, 12), a, 3).o(0, 0, 40, a, 3).o(0, 0, 58, b, 2)).g(24, H - 14, 1, r() * 40, () => p.l(shapes.GEAR(52, 66, 10), a, 3).o(0, 0, 26, a, 3));
    p.l(`M${W - 210} ${H - 22}H${W - 30}M${W - 210} ${H - 29}V${H - 15}M${W - 30} ${H - 29}V${H - 15}`, a, 2);
  },
  science(p, { W, H, a, b, c, r }) {
    const hex = (x, y, R) => `M${[0, 1, 2, 3, 4, 5].map((k) => `${n(x + R * Math.sin((k * Math.PI) / 3))} ${n(y - R * Math.cos((k * Math.PI) / 3))}`).join('L')}Z`;
    const R = 34, w = R * Math.sqrt(3);
    for (let k = 0; k < 4; k++) for (let j = 0; j < 3; j++) if (r() > 0.25) p.l(hex(W - 14 - k * w - (j % 2) * (w / 2), 14 + j * R * 1.5, R - 3), k + j > 2 ? c : a, 2.6);
    for (let k = 0; k < 6; k++) for (let j = 0; j < 2; j++) if (r() > 0.3) p.l(hex(20 + k * w + (j % 2) * (w / 2), H - 12 - j * R * 1.5, R - 3), k > 2 ? c : a, 2.6);
    for (let k = 0; k < 8; k++) p.c(W * r(), 110 + r() * (H - 190), 3 + r() * 5, k % 2 ? b : c);
  },
  maths(p, { W, H, a, b, r }) {
    let d = '';
    for (let x = 20; x < W; x += 20) d += `M${x} 0V${H}`;
    for (let y = 20; y < H; y += 20) d += `M0 ${y}H${W}`;
    p.l(d, mix(p.scene.theme.paper, a, 0.42), 1);
    const x = W - 150, y = 92;
    p.l(`M${x} 10V${y}H${W - 16}`, a, 2.4).l(`M${x + 6} ${y - 8}C${x + 50} ${y - 10} ${x + 80} ${y - 40} ${x + 100 + r() * 16} 12`, b, 3.4);
    p.l(`M20 ${H - 14}L20 ${H - 84}L${n(120 + r() * 40)} ${H - 14}Z`, b, 2.6).l(`M20 ${H - 26}H32V${H - 14}`, b, 2).o(W - 60, H - 36, 26, a, 2.4).l(`M${W - 60} ${H - 36}L${W - 40} ${H - 52}`, a, 2.4);
  },
};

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
  const t = scene.theme, draw = SCENERY[t.world];
  if (!draw) return;
  const p = new Paint(scene), r = chance(seed), [x, y, z] = t.order.map((c) => t.colour(c));
  const tone = LOOK[t.world].tone[0];
  draw(p, { W: w, H: h, a: hush(t, tone), b: hush(t, x, 0.75), c: hush(t, i % 2 ? y : z, 0.6), r, t, i });
  // What would lie behind words steps back, so that they stand on calm paper.
  const said = scene.items.concat(over).flatMap((it) => (it.turn ? [] : it.els.filter((e) => e && e.t === 'text').map((e) => { const long = widthOf(e.v, e.s, e.b), x0 = (it.x || 0) + e.x - (e.a === 'middle' ? long / 2 : e.a === 'end' ? long : 0), y0 = (it.y || 0) + e.y; return [x0 - 8, y0 - e.s * 0.8, x0 + long + 8, y0 + e.s * 0.8]; })));
  const calm = (e, k, x0, y0) => {
    if (e.t === 'g') return e.els.forEach((q) => calm(q, k * (e.k || 1), x0 + e.x * k, y0 + e.y * k));
    const box = reach(e).map((v, j) => v * k + (j % 2 ? y0 : x0));
    if (said.some((s) => s[0] < box[2] && box[0] < s[2] && s[1] < box[3] && box[1] < s[3])) for (const key of ['fill', 'stroke']) if (/^#/.test(e[key] || '')) e[key] = mix(t.paper, e[key], 0.35);
  };
  p.els.forEach((e) => calm(e, 1, 0, 0));
  // Wires, axes and the fine rings of banknotes must not be taken for lines of the drawing itself.
  if (/^(?:tech|maths|money|law)$/.test(t.world)) for (const e of p.els) if (/^#/.test(e.stroke || '')) e.stroke = mix(t.paper, e.stroke, 0.55);
  scene.item('back', {}, p.els);
}

module.exports = { worldOf, worldFor, scenery, reach, chance, hush, LOOK, NAMES, LOUD };
