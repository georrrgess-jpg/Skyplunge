'use strict';
// A small language for pictures. A model writes some twenty short lines, and
// this machine paints them: light of the time of day, air between near and far,
// shadows, texture, and well-built animals, people, trees and houses.
//
//   sky sunset | sun 70 45 7 | mountains 58 purple | sea 62 | boat 30 74 16 red flip
//
// Places are percent of the picture: X from the left, Y from the top. For
// things that stand on the ground, Y is where their feet are. Sizes are
// percent of the picture's height.
const C = require('./colour');
const P = require('./pic');
const L = require('./land');
const { CREATURES } = require('./creatures');
const { THINGS, HAIR } = require('./things');
const { astride, MOUNT } = require('./people');
const { WORDS, ROLES } = require('./kinds');
const rooms = require('./rooms'), places = require('./places');

const { Pic, random, smooth, straight, oval, rect, f } = P;
// A runaway script must not hold up the mouse: so many lines, copies in one scatter, copies in all, and letters of SVG.
const MOST_ITEMS = 160, MOST_COPIES = 60, COPIES_IN_ALL = 500, LARGEST = 4e6, LONGEST = 12000;

const ALIASES = {
  ...WORDS,
  pony: 'horse', foal: 'horse', stallion: 'horse', mare: 'horse', bouquet: 'vase', fruits: 'bowl', fruitbowl: 'bowl',
  kitten: 'cat', kitty: 'cat', puppy: 'dog', bunny: 'rabbit', hare: 'rabbit', cub: 'bear', teddy: 'bear', teddybear: 'bear', dino: 'dinosaur', orca: 'whale', chick: 'duck', duckling: 'duck', robin: 'bird', bluebird: 'bird', goldfish: 'fish', clownfish: 'fish', husky: 'wolf', rat: 'mouse', tortoise: 'turtle', bumblebee: 'bee', piglet: 'pig', ape: 'monkey', chimp: 'monkey',
  cottage: 'house', rooftop: 'roof', home: 'house', hut: 'cabin', sailboat: 'boat', yacht: 'boat', automobile: 'car', spaceship: 'rocket', saturn: 'planet', globe: 'earth', world: 'earth', coffee: 'cup', tea: 'cup', mug: 'cup', present: 'gift', fire: 'campfire', bonfire: 'campfire', stone: 'rock', boulder: 'rock', shrub: 'bush', spruce: 'pine', conifer: 'pine', palmtree: 'palm', oaktree: 'oak', cherry: 'blossom', maple: 'autumn', streetlight: 'lantern', lamppost: 'lantern', toadstool: 'mushroom',
  man: 'person', woman: 'person', boy: 'person', girl: 'person', child: 'person', kid: 'person', people: 'person', face: 'portrait', bust: 'portrait', hotairballoon: 'balloon', poppy: 'flower', lily: 'tulip', ocean: 'sea', water: 'sea', skyline: 'city', town: 'city', pond: 'lake', path: 'road', river: 'road', field: 'hills', meadow: 'hills', desert: 'dunes', shape: 'blob', polygon: 'poly', ellipse: 'oval', rectangle: 'box', title: 'text', words: 'text', fogbank: 'fog', mist: 'fog',
};
const PLACED = new Set([...Object.keys(CREATURES), ...Object.keys(THINGS)]);
const OPEN_AIR = new Set(['balloon', 'bird', 'butterfly', 'bee', 'rocket', 'planet', 'earth', 'heart', 'star', 'fish', 'whale', 'octopus', 'cloud', 'eagle', 'dragonfly', 'airplane', 'helicopter', 'ufo', 'kite', 'shark', 'dolphin', 'seahorse', 'jellyfish', 'submarine', 'mermaid', 'partyballoon']);
// What is lit from behind casts no long shadow when it flies, glows or is made of light.
const NO_SHADOW = new Set([...OPEN_AIR, 'portrait', 'branch', 'roof', 'ghost', 'swan', 'parrot', 'sloth', 'bridge', 'volcano', 'waterfall', 'campfire', 'mermaid']), NO_RIM = new Set(['tree', 'oak', 'blossom', 'autumn', 'birch', 'pine', 'fir', 'snowpine', 'bush', 'branch', 'roof', 'volcano', 'waterfall', 'campfire', 'planet', 'earth', 'star', 'ghost', 'jellyfish']);

/** Splits "boat 30 74 16 red flip" into its name, numbers, colours and remaining words. */
function readItem(text) {
  const words = text.trim().match(/"[^"]*"|“[^”]*”|\S+/g) || [];
  let name = (words.shift() || '').toLowerCase().replace(/[:,]$/, '').replace(/[^a-z]/g, '');
  const spoken = name;
  if (!Object.hasOwn(ITEMS, name) && !PLACED.has(name)) name = ALIASES[name] || (name.endsWith('s') && (Object.hasOwn(ITEMS, name.slice(0, -1)) || PLACED.has(name.slice(0, -1)) ? name.slice(0, -1) : ALIASES[name.slice(0, -1)])) || name;
  const item = { name, spoken, n: [], colours: [], words: [], label: '' };
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/,$/, '');
    if (/^["“]/.test(w)) item.label = w.slice(1, -1);
    else if (/^-?\d*\.?\d+%?$/.test(w)) item.n.push(Math.max(-400, Math.min(400, parseFloat(w))));
    else if (/^-?(?:\d*\.)?\d+(?:,-?(?:\d*\.)?\d+)+$/.test(w)) item.n.push(...w.split(',').map((v) => Math.max(-400, Math.min(400, parseFloat(v)))));
    else {
      // "Dark skin" and "grey hair" say what somebody looks like, not what colour their clothes are.
      if (/^(?:skin|hair)$/i.test(words[i + 1] || '')) { item.words.push(w.toLowerCase(), words[++i].toLowerCase()); continue; }
      const two = C.read(`${w} ${words[i + 1] || ''}`), one = C.read(w);
      if (two && /^[a-z]+$/i.test(words[i + 1] || '')) [item.colours, i] = [[...item.colours, two], i + 1];
      else if (one) {
        item.colours.push(one);
        item.words.push(w.toLowerCase());
      } else item.words.push(w.toLowerCase().replace(/[^a-z0-9:=.-]/g, ''));
    }
  }
  return item;
}

const has = (item, ...any) => any.some((w) => item.words.includes(w));

/** The words that dress a person: "woman 40 90 30 red long black hair". */
function dressed(item) {
  const w = item.words, o = {};
  o.hair = ['long', 'short', 'bun', 'curly', 'bald'].find((k) => w.includes(k)) || (/woman|girl/.test(item.spoken) ? 'long' : 'short');
  const at = w.indexOf('hair'), before = at > 0 ? w.slice(Math.max(0, at - 2), at) : [];
  const shade = before.find((k) => Object.hasOwn(HAIR, k)) || w.find((k) => ['blond', 'blonde', 'ginger', 'auburn'].includes(k));
  if (shade) o.hairColour = HAIR[shade];
  const tone = { fair: 0, pale: 0, light: 1, tan: 2, olive: 2, brown: 3, dark: 4, darkskin: 4, black: 5 };
  const skin = w.find((k, i) => Object.hasOwn(tone, k) && w[i + 1] === 'skin');
  if (skin) o.skin = C.SKIN[tone[skin]];
  if (/girl|boy|child|kid/.test(item.spoken) || has(item, 'child')) o.child = true;
  if (has(item, 'dress') || (/woman|girl/.test(item.spoken) && !has(item, 'trousers', 'jeans', 'pants'))) o.dress = !has(item, 'trousers', 'jeans', 'pants');
  if (has(item, 'wave', 'waving')) o.wave = true;
  if (has(item, 'glasses')) o.glasses = true;
  if (has(item, 'old')) (o.old = true), (o.hairColour ||= HAIR.grey);
  if (has(item, 'beard')) o.beard = true;
  if (/^(?:man|boy)$/.test(item.spoken) || has(item, 'man', 'boy', 'beard')) o.man = true;
  if (has(item, 'hat')) o.hat = item.colours[1] || C.NAMES.straw;
  // "riding:horse", "sitting:bench", "holding:balloon", "playing:guitar", "running": what they are doing, and with what.
  const does = w.map((k) => /^(sitting|riding|holding|playing|kicking|running|walking|jumping|dancing)(?::([a-z]+))?$/.exec(k)).find(Boolean);
  if (does) o.does = [does[1], ALIASES[does[2]] || does[2]];
  const worn = item.colours.filter((c) => !shade || c !== C.read(shade));
  if (does && worn[1]) o.thing = worn[1];
  return { colour: worn[0], o };
}

// Nothing green grows on the water: only on the piece of land that was painted into it.
const ashore = (p, g, fn) => (!g.wet ? fn() : g.shore ? p.within(g.shore, fn) : undefined);

// Everything one can write, apart from the things in creatures.js and things.js.
// x and y turn percent into units; u turns a size into units.
const ITEMS = {
  sky(p, i, g) { g.sky(); },
  paper(p, i) { const c = i.colours[0] || '#fbf4e6', to = i.colours[1]; if (p.clear) return; p.write(`<rect x="-20" y="-20" width="${p.W + 40}" height="${p.H + 40}" fill="${p.m.line || p.m.neon ? p.m.paper : p.m.flat && !to ? c : p.radial([[0, C.mix(c, '#ffffff', 0.4)], [0.6, c], [1, to || C.shade(c, 0.14)]], { cx: 0.5, cy: 0.42, r: 0.8 })}"/>`); },
  nebula(p, i) { L.nebula(p, i.colours.length ? i.colours : undefined); },
  stars(p, i) { L.stars(p, i.n[0] || 120, { below: p.time === 'space' ? p.H : p.H * 0.66 }); },
  sun(p, i, g) { L.sun(p, g.x(i.n[0], 75), g.y(i.n[1], 25), g.u(i.n[2], 7), { rays: has(i, 'rays') || p.time === 'sunset', colour: i.colours[0] }); },
  moon(p, i, g) { L.moon(p, g.x(i.n[0], 76), g.y(i.n[1], 20), g.u(i.n[2], 7), { crescent: has(i, 'crescent', 'half') }); },
  cloud(p, i, g) { L.cloud(p, g.x(i.n[0], 50), g.y(i.n[1], 20), g.u(i.n[2], 12), { colour: i.colours[0] }); },
  clouds(p, i, g) { L.clouds(p, i.n[0] || 5, { horizon: g.horizon }); },
  aurora(p) { L.aurora(p); },
  rainbow(p, i, g) { L.rainbow(p, g.x(i.n[0], 50), g.y(i.n[1], 70), g.u(i.n[2], 55)); },
  rain(p, i) { L.weather(p, 'rain', i.n[0] && i.n[0] * 2); },
  snow(p, i) { L.weather(p, 'snow', i.n[0] && i.n[0] * 2); },
  fog(p, i, g) { L.weather(p, 'fog', i.n.length ? g.y(i.n[0]) : g.horizon); },
  mountains(p, i, g) { L.mountains(p, g.y(i.n[0], 62), i.colours[0] || '#6f7fae', { rise: g.u(i.n[1], 32), peaks: Math.max(2, Math.min(9, i.n[2] || 5)), snow: !has(i, 'bare') }); },
  hills(p, i, g) { g.wet = false; L.hills(p, g.y(i.n[0], 66), i.colours[0] || (p.time === 'winter' ? '#f4f8fd' : '#6aa552'), { rows: Math.max(1, Math.min(6, i.n[1] || 3)), rise: g.u(i.n[2], 13), trees: has(i, 'trees') }); },
  dunes(p, i, g) { g.wet = false; L.hills(p, g.y(i.n[0], 62), i.colours[0] || '#e8b873', { rows: 4, rise: g.u(i.n[1], 17) }); },
  ground(p, i, g) { g.wet = false; const y = g.y(i.n[0], 74), c = i.colours[0] || (p.time === 'winter' ? '#f4f8fd' : p.time === 'underwater' ? '#d9c592' : '#7fb35a'); L.land(p, L.down(L.ridge(p, y, 26, { rough: 0.5 }), p), c, 0, y - 20, p.H); },
  floor(p, i, g) { const y = g.y(i.n[0], 78), c = i.colours[0] || '#d9b48a'; L.land(p, rect(-20, y, p.W + 40, p.H), c, 0, y, p.H + 120); if (p.m.line) p.stroke(`M0 ${f(y)}H${p.W}`, '#23222b', 4); },
  beach(p, i, g) { g.wet = false; const y = g.y(i.n[0], 82), n = L.ridge(p, y, 46, { rough: 0.4 }); p.shape(L.down(n.map((v, k) => (k % 2 ? v - 13 : v)), p), '#ffffff', { op: 0.75, flat: true, bare: true }); L.land(p, L.down(n, p), i.colours[0] || '#f0d9a4', 0, y - 40, p.H + 60); },
  sea(p, i, g) { g.wet = true; L.sea(p, g.y(i.n[0], 60), i.colours[0] || '#3b78b8', { lightAt: g.lightAt, to: i.n[1] ? g.y(i.n[1]) : undefined }); },
  lake(p, i, g) { L.lake(p, g.x(i.n[0], 50), g.y(i.n[1], 80), g.u(i.n[2], 60), i.colours[0] || '#3f86c4'); },
  road(p, i, g) { const wet = i.spoken === 'river'; L.road(p, g.x(i.n[0], 58), g.y(i.n[1], Math.max(66, g.horizon / 10)), i.colours[0] || (wet ? '#4f9bd8' : '#d8bf94'), { width: g.u(i.n[2], 33), dashes: has(i, 'dashes', 'line'), bend: has(i, 'left') ? -1 : 1 }); },
  city(p, i, g) { L.city(p, g.y(i.n[0], 74), i.colours[0] || '#6a6f9c', { rise: g.u(i.n[1], 40), rows: Math.max(1, Math.min(3, i.n[2] || 2)) }); },
  forest(p, i, g) {
    const y = g.y(i.n[0], 70), size = g.u(i.n[1], 26), kind = ['pine', 'snowpine', 'birch', 'palm', 'autumn', 'blossom', 'tree', 'oak'].find((k) => has(i, k)) || (p.time === 'winter' ? 'snowpine' : 'pine');
    L.land(p, L.down(L.ridge(p, y - size * 0.02, 14, { rough: 0.4 }), p), i.colours[1] || (kind === 'snowpine' ? '#eef4fb' : '#5f8f4c'), 0.3, y - 20, p.H);
    for (const row of [0, 1, 2]) for (let x = -20 + row * 25; x < p.W + 40; x += size * p.between(0.32, 0.5)) p.at(x, y + row * size * 0.16, size * (0.74 + row * 0.16) * p.between(0.8, 1.15), { far: 0.62 - row * 0.28 }).draw((s) => THINGS[kind](s, i.colours[0]));
  },
  grass(p, i, g) { ashore(p, g, () => L.grass(p, g.y(i.n[0], 88), i.colours[0] || '#5a9a45', { n: i.n[1] || 80, tall: g.u(i.n[2], 5) })); },
  meadow(p, i, g) { ashore(p, g, () => L.grass(p, g.y(i.n[0], 84), i.colours[0] || '#5a9a45', { n: i.n[1] || 110, tall: 50, flowers: 60 })); },
  flowers(p, i, g) { ashore(p, g, () => L.grass(p, g.y(i.n[0], 86), '#5a9a45', { n: Math.min(120, i.n[1] || 34), tall: 56, flowers: 120 })); },
  bubbles(p) { L.depths(p); },
  rays(p, i, g) { p.glow(g.x(i.n[0], 50), g.y(i.n[1], 0), g.u(i.n[2], 110), i.colours[0] || p.light.warm, 0.6); },
  glow(p, i, g) { p.glow(g.x(i.n[0], 50), g.y(i.n[1], 50), g.u(i.n[2], 30), i.colours[0] || p.light.warm, 0.75); },
  shadow(p, i, g) { p.ground(g.x(i.n[0], 50), g.y(i.n[1], 85), g.u(i.n[2], 20), g.u(i.n[3], (i.n[2] || 20) * 0.18), 0.5); },
  confetti(p, i) { const cs = i.colours.length > 1 ? i.colours : ['#e5484d', '#fbd445', '#3f7fdc', '#4fa35b', '#f48fb1', '#8655c7']; for (let k = 0; k < Math.min(220, i.n[0] || 90); k++) { const x = p.between(0, p.W), y = p.between(0, p.H), r = p.between(5, 11); p.group(`transform="rotate(${f(p.between(0, 180))} ${f(x)} ${f(y)})"`, () => p.shape(k % 3 ? rect(x, y, r * 2, r * 0.8, 1) : oval(x, y, r * 0.6), cs[k % cs.length], { flat: true, fine: true })); } },
  hearts(p, i) { for (let k = 0; k < Math.min(60, i.n[0] || 16); k++) p.at(p.between(0.04, 0.96) * p.W, p.between(0.1, 0.95) * p.H, p.between(26, 74), { turn: p.between(-22, 22) }).draw((s) => THINGS.heart(s, i.colours[0])); },

  // Shapes of one's own
  circle(p, i, g) { p.shape(oval(g.x(i.n[0], 50), g.y(i.n[1], 50), g.u(i.n[2], 10)), i.colours[0] || '#f7a928', g.look(i)); },
  oval(p, i, g) { p.shape(oval(g.x(i.n[0], 50), g.y(i.n[1], 50), g.u(i.n[2], 14), g.u(i.n[3], 9)), i.colours[0] || '#f7a928', g.look(i)); },
  ring(p, i, g) { p.stroke(oval(g.x(i.n[0], 50), g.y(i.n[1], 50), g.u(i.n[2], 14)), i.colours[0] || '#f7a928', g.u(i.n[3], 2)); },
  box(p, i, g) { p.shape(rect(g.x(i.n[0], 40), g.y(i.n[1], 40), g.w(i.n[2], 20), g.u(i.n[3], 20), has(i, 'round') ? 26 : 5), i.colours[0] || '#3f7fdc', { ...g.look(i), up: true }); },
  blob(p, i, g) { if (i.n.length >= 6) g.shore = smooth(g.points(i.n), true), p.shape(g.shore, i.colours[0] || '#4fa35b', g.look(i)); },
  poly(p, i, g) { if (i.n.length >= 6) g.shore = straight(g.points(i.n)), p.shape(g.shore, i.colours[0] || '#4fa35b', g.look(i)); },
  line(p, i, g) { if (i.n.length >= 5) p.stroke(has(i, 'straight') || i.n.length === 5 ? straight(g.points(i.n.slice(1)), false) : smooth(g.points(i.n.slice(1))), i.colours[0] || '#23222b', g.u(i.n[0])); },
  brush(p, i, g) { if (i.n.length >= 5) brush(p, ['ink', 'pencil', 'marker', 'watercolour', 'chalk', 'pen'].find((k) => has(i, k)) || 'ink', i.colours[0] || '#23222b', g.u(i.n[0]), g.points(i.n.slice(1))); },
  text(p, i, g) { const size = g.u(i.n[2], 8), dark = i.colours[0] || (C.luma(p.light.sky[1]) > 0.62 && !p.m.chalk && !p.m.neon ? '#23222b' : '#fffdf6'); if (i.label) p.words(i.label, g.x(i.n[0], 50), g.y(i.n[1], 15), Math.min(size, (p.W * 0.94) / (i.label.length * 0.56)), dark, { font: ['serif', 'hand', 'poster', 'sans'].find((k) => has(i, k)) || 'sans', rim: i.colours[1] }); },
  vignette(p) { L.vignette(p, 0.45); },
  // Something close to the eye, out of focus: it gives a picture its depth.
  frame(p, i) { L.frame(p, has(i, 'left') ? -1 : 1, i.colours[0]); },
  // A wave in front of what swims, so that it is in the water and not on top of it.
  waterline(p, i, g) { L.waterline(p, g.y(i.n[0], 80), i.colours[0] || '#3b78b8', g.x(i.n[1], 50), g.u(i.n[2], 60)); },
  shafts(p, i, g) { L.shafts(p, g.lamp ? g.lamp.x : g.x(i.n[0], 70)); },
  ...rooms.ITEMS,
  ...places.ITEMS,
};

/** One stroke of a real tool: pressure, bristles, dry ends. */
function brush(p, kind, colour, width, pts) {
  const c = p.tone(colour), out = [];
  for (let i = 0; i < pts.length; i += 2) out.push([pts[i], pts[i + 1]]);
  if (kind === 'marker' || kind === 'pen') return p.stroke(smooth(pts), colour, width, { op: kind === 'marker' ? 0.82 : 1 });
  if (kind === 'watercolour') {
    p.write(`<path d="${smooth(pts)}" fill="none" stroke="${C.mix(c, '#ffffff', 0.25)}" stroke-width="${f(width)}" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/><path d="${smooth(pts)}" fill="none" stroke="${c}" stroke-width="${f(width * 0.55)}" stroke-linecap="round" stroke-linejoin="round" opacity=".35"/>`);
    return;
  }
  if (kind === 'pencil' || kind === 'chalk') {
    const n = kind === 'chalk' ? 7 : 4;
    for (let k = 0; k < n; k++) {
      const off = (k / (n - 1) - 0.5) * width * 0.8;
      p.write(`<path d="${smooth(out.flatMap(([x, y]) => [x + off + p.between(-1.2, 1.2), y + off * 0.6 + p.between(-1.2, 1.2)]))}" fill="none" stroke="${c}" stroke-width="${f(width / n + 0.8)}" stroke-linecap="round" opacity="${kind === 'chalk' ? 0.62 : 0.5}" stroke-dasharray="${f(p.between(40, 120))} ${f(p.between(1, 4))}"/>`);
    }
    return;
  }
  // Ink: thin where it starts, full in the middle, lifted at the end.
  const left = [], right = [], N = out.length - 1;
  out.forEach(([x, y], k) => {
    const [a, b] = [out[Math.max(0, k - 1)], out[Math.min(N, k + 1)]], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = (width / 2) * (0.14 + 0.86 * Math.sin(Math.PI * Math.min(1, 0.08 + (k / N) * 0.9)) ** 0.7);
    left.push(x - ((b[1] - a[1]) / len) * w, y + ((b[0] - a[0]) / len) * w);
    right.unshift([x + ((b[1] - a[1]) / len) * w, y - ((b[0] - a[0]) / len) * w]);
  });
  p.write(`<path d="${smooth(left.concat(right.flat()), true, 0.9)}" fill="${c}"/>`);
}

/** Puts one thing in its place: further up the ground is further away. */
function place(p, item, g) {
  const { name, n, colours } = item;
  // "birds" or "butterflies 60 30": some small ones, spread out, not a single large one.
  if (['bird', 'butterfly', 'bee', 'bat', 'fish'].includes(name) && item.spoken !== name && n.length < 3 && /s$/.test(item.spoken)) {
    const [x, y] = [n[0] ?? 62, n[1] ?? (name === 'fish' ? 55 : 24)];
    for (let k = 0; k < 6; k++) place(p, { ...item, spoken: name, n: [x + (k - 2.5) * 6 + p.between(-2, 2), y + (k % 3) * 5 + p.between(-2.5, 2.5), p.between(4, 6.5)] }, g);
    return;
  }
  const draw = CREATURES[name] || THINGS[name];
  // Head and shoulders are cut by the lower edge and never float above it, unless they are a small picture in the picture.
  const y = name === 'portrait' && (n[2] ?? 84) > 50 ? Math.max(g.y(n[1] ?? 100), p.H) : g.y(Math.max(4, Math.min(112, n[1] ?? 86)));
  // Nothing loses its head at the top but what towers behind something else, and nothing stands wholly outside.
  const size = OPEN_AIR.has(name) || n[1] > 100 || has(item, 'behind') ? g.u(n[2], 30) : Math.min(g.u(n[2], 30), Math.max(60, y * 0.985));
  const x = g.x(Math.max(1, Math.min(99, n[0] ?? 50)));
  const air = OPEN_AIR.has(name) || has(item, 'near') ? 0 : has(item, 'far') ? 0.45 : has(item, 'behind') ? 0.14 : Math.max(0, Math.min(0.5, ((p.H * 0.86 - y) / Math.max(120, p.H * 0.86 - g.horizon)) * 0.34));
  const spot = p.at(x, y, size, { flip: has(item, 'flip', 'left'), turn: Number(/^turn:?(-?\d+)$/.exec(item.words.find((w) => w.startsWith('turn')) || '')?.[1] || 0), far: air });
  spot.asleep = has(item, 'asleep', 'sleeping');
  const paint = (fn) => lit(p, g, spot, { name, size, x, y, air }, fn);
  if (name === 'person' || name === 'portrait') {
    const { colour, o } = dressed(item);
    paint((s) => draw(s, colour || (name === 'person' ? g.pick(['#e5484d', '#3f7fdc', '#f7a928', '#4fa35b', '#8655c7', '#23a094']) : '#3f7fdc'), { ...o, draw: (what) => (CREATURES[what] || THINGS[what])?.(s, o.thing) }));
  } else if (ROLES.has(name)) {
    // Their costume says how they wear their hair, unless the wish does.
    const { colour, o } = dressed(item), keep = Object.fromEntries(Object.entries(o).filter(([k]) => ['skin', 'hairColour', 'glasses'].includes(k)));
    const role = (s) => draw(s, colour, { ...keep, ...(has(item, 'long', 'short', 'bun', 'curly') ? { hair: o.hair } : {}) });
    paint((s) => (o.does?.[0] === 'riding' && Object.hasOwn(MOUNT, o.does[1]) && !/cycle/.test(o.does[1]) ? astride(s, o.does[1], role, (what) => (CREATURES[what] || THINGS[what])(s, o.thing)) : role(s)));
  } else if (name === 'house') paint((s) => draw(s, colours[0], { roof: colours[1] }));
  else if (name === 'tree') paint((s) => draw(s, colours[0], { fruit: has(item, 'apples', 'fruit') ? '#e5484d' : undefined }));
  else paint((s) => draw(s, colours[0], { lying: has(item, 'lying', 'curled'), walking: has(item, 'walking'), swimming: has(item, 'swimming'), flying: name === 'bird' && (y < g.horizon || has(item, 'flying')) }));
}

/** One light for the whole picture: what stands before the sun throws its shadow towards us, and has a bright edge on that side. */
function lit(p, g, spot, { name, size, x, y, air }, fn) {
  const soft = ['paint', 'pastel', 'watercolour'].includes(p.medium) && !p.clear && !p.sticker, sun = g.lamp;
  if (!soft || !sun || size < 130 || p.studies >= 14) return spot.draw(fn);
  p.studies = (p.studies || 0) + 1;
  const from = p.out.length;
  spot.draw(fn);
  const own = p.out.splice(from).join(''), out = [], away = Math.max(-1.5, Math.min(1.5, ((x - sun.x) / p.W) * 2.6)), low = Math.max(0, Math.min(1, (sun.y - 150) / 380));
  if (!NO_SHADOW.has(name) && !g.wet && size > 180 && y > g.horizon) {
    const long = 0.26 + low * 0.34, id = p.define('cast', (i) => `<filter id="${i}" x="-20%" y="-20%" width="140%" height="140%"><feColorMatrix values="0 0 0 0 ${f(C.rgb(p.light.dark)[0] / 255)} 0 0 0 0 ${f(C.rgb(p.light.dark)[1] / 255)} 0 0 0 0 ${f(C.rgb(p.light.dark)[2] / 255)} 0 0 0 1 0"/><feGaussianBlur stdDeviation="7"/></filter>`);
    out.push(`<g opacity="${f((p.light.lamps ? 0.34 : 0.5) * (1 - air))}" transform="matrix(1 0 ${f(-away * long)} ${f(-long)} ${f(away * long * y)} ${f(y * (1 + long))})"><g filter="url(#${id})">${own}</g></g>`);
  }
  if (NO_RIM.has(name) || p.medium === 'watercolour') out.push(own);
  else {
    const dir = away > 0 ? 1 : -1, w = f(Math.max(2.2, Math.min(5.5, size * 0.011)) * dir), warm = C.mix(p.light.warm, '#ffffff', 0.25);
    const id = p.define(`rim${w}`, (i) => `<filter id="${i}" x="-5%" y="-5%" width="110%" height="110%"><feOffset in="SourceAlpha" dx="${w}" dy="${f(Math.abs(w) * 0.7)}" result="o"/><feComposite in="SourceAlpha" in2="o" operator="out" result="e"/><feGaussianBlur in="e" stdDeviation="1.6" result="b"/><feFlood flood-color="${warm}" flood-opacity="${p.light.lamps ? 0.5 : 0.62}"/><feComposite in2="b" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="r"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="r"/></feMerge></filter>`);
    out.push(`<g filter="url(#${id})">${own}</g>`);
  }
  p.write(out.join(''));
}

/** Takes a script apart. */
function read(script) {
  const parts = String(script).slice(0, LONGEST).replace(/\\n/g, '\n').split(/[|\n]/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#')).slice(0, MOST_ITEMS);
  const items = parts.map((text) => ({ ...readItem(text), text })), unknown = [];
  let title = '', medium, seed;
  const kept = [];
  for (const [i, it] of items.entries()) {
    if (it.name === 'style' || it.name === 'medium') medium ||= it.words.map((x) => MEDIUM[x] || x).find((x) => Object.hasOwn(P.MEDIA, x));
    else if (it.name === 'seed') seed ||= String(it.n[0]);
    else if (Object.hasOwn(ITEMS, it.name) || PLACED.has(it.name) || ['scatter', 'mirror', 'clear', 'light'].includes(it.name)) kept.push(it);
    else if (i === 0 && !title) title = parts[0].replace(/^["“]|["”]$/g, '').slice(0, 60);
    else unknown.push(it.spoken);
  }
  return { kept, unknown, title, medium, seed };
}
const HORIZON = new Set(['mountains', 'city']), LAND = new Set(['ground', 'hills', 'dunes', 'beach', 'sea', 'forest', 'floor', 'lake', 'waterline']), ON_LAND = new Set(['road', 'grass', 'meadow', 'flowers', 'scatter']);
/** Mountains and houses end at the horizon. What stands in front of them must not stand in the sky, so there is ground. */
function grounded(kept, time) {
  const far = kept.findLastIndex((i) => HORIZON.has(i.name)), y = kept[far]?.n[0] ?? 66;
  if (far < 0 || time === 'space' || kept.some((i) => LAND.has(i.name))) return kept;
  if (!kept.some((i) => ON_LAND.has(i.name) || (PLACED.has(i.name) && !OPEN_AIR.has(i.name) && (i.n[1] ?? 86) > y))) return kept;
  const white = time === 'winter' || kept.some((i) => i.name === 'snow' || i.words.includes('snowpine')), colour = white ? '#f4f8fd' : kept[far].name === 'city' ? '#8b91a1' : '';
  const text = `ground ${Number((y - 0.6).toFixed(1))} ${colour}`.trim();
  return kept.toSpliced(far + 1, 0, { ...readItem(text), text });
}

/** Whether a script is worth painting: how many of its lines are understood. */
const count = (script) => { const { kept, unknown } = read(script); return { count: kept.length, unknown }; };

/**
 * Paints a script.
 * @param options w, h in pixels; medium from pic.js; clear for a see-through background
 * @returns { svg, title, count, unknown } `unknown` are words it did not understand
 */
function paint(script, { w = 1536, h = 1024, medium, clear = false, sticker = false, seed } = {}) {
  const { kept: said, unknown, title, medium: named, seed: sown } = read(script);
  medium ||= named;
  seed ||= sown;
  if (said.some((i) => i.name === 'clear')) clear = true;
  const sky = said.find((i) => i.name === 'sky' || i.name === 'light');
  const time = sky?.words.map(P.timeOf).find(Boolean) || (sky?.name === 'sky' ? 'day' : 'studio'), kept = clear ? said : grounded(said, time);
  const p = new Pic({ w, h, medium: medium || 'paint', time, seed: seed || script, clear, sticker });
  const flatLand = kept.find((i) => ['sea', 'hills', 'mountains', 'city', 'dunes', 'ground', 'beach', 'forest', 'floor'].includes(i.name));
  const lamp = kept.find((i) => i.name === 'sun' || i.name === 'moon');
  const g = {
    horizon: Math.max(120, Math.min(940, (flatLand?.n[0] ?? 64) * 10)),
    lamp: lamp ? { x: ((lamp.n[0] ?? 75) / 100) * p.W, y: (lamp.n[1] ?? 22) * 10 } : null,
    lightAt: lamp ? ((lamp.n[0] ?? 75) / 100) * p.W : null,
    x: (v, or) => ((v ?? or) / 100) * p.W, y: (v, or) => (v ?? or) * 10, u: (v, or) => Math.max(0.1, v ?? or) * 10, w: (v, or) => ((v ?? or) / 100) * p.W,
    points: (n) => n.slice(0, 400).map((v, k) => (k % 2 ? v * 10 : (v / 100) * p.W)),
    look: (i) => ({ flat: has(i, 'flat'), op: has(i, 'faint') ? 0.35 : has(i, 'clear', 'glass') ? 0.6 : 1, soft: has(i, 'soft', 'blurred') ? 24 : 0, bare: has(i, 'soft', 'noline') }),
    pick: (list) => list[Math.floor(p.rnd() * list.length)],
    sky: () => clear || L.sky(p, { horizon: g.horizon }),
  };
  // Low suns warm the light from their own side.
  if (lamp?.n[0] !== undefined) p.light = { ...p.light, side: lamp.n[0] < 50 ? -1 : 1 };
  if (clear) kept.splice(0, kept.length, ...kept.filter((i) => !['sky', 'paper', 'vignette', 'light'].includes(i.name)));
  else if (!kept.some((i) => ['sky', 'paper'].includes(i.name))) ITEMS.paper(p, { colours: [], words: [] });
  if (p.light.stars && !clear && !kept.some((i) => i.name === 'stars')) kept.splice(1, 0, { name: 'stars', n: [p.time === 'space' ? 200 : 110], colours: [], words: [] });
  let mirrored = null;
  const put = (it) => (PLACED.has(it.name) ? place(p, it, g) : ITEMS[it.name]?.(p, it, g));
  const times = new Map();
  p.copies = COPIES_IN_ALL;
  for (const it of kept) {
    if (p.size > LARGEST) break;
    // Chance belongs to the line, so that changing one line leaves the rest as it was.
    const nth = (times.get(it.text) || 0) + 1;
    times.set(it.text, nth);
    p.rnd = random(`${seed || ''}|${it.text}|${nth}`);
    if (it.name === 'mirror') {
      // "mirror ... mirror end": what lies between is painted on both sides.
      if (mirrored === null) mirrored = p.out.length;
      else mirrored = double(p, mirrored);
    } else if (it.name === 'scatter') scatter(p, it, g, put);
    else put(it);
  }
  if (mirrored !== null) double(p, mirrored);
  if (!clear && (sky || kept.some((i) => i.name === 'paper')) && !kept.some((i) => i.name === 'vignette')) L.vignette(p, 0.3);
  return { svg: p.finish(), title, count: said.length, unknown, medium: p.medium, time };
}
const MEDIUM = { watercolor: 'watercolour', aquarelle: 'watercolour', sketch: 'pencil', drawing: 'pencil', charcoal: 'pencil', line: 'ink', lineart: 'ink', comic: 'ink', crayon: 'pastel', oil: 'paint', painting: 'paint', gouache: 'flat', vector: 'flat', blackboard: 'chalk', chalkboard: 'chalk', paper: 'papercut', collage: 'papercut', coloring: 'colouring' };

function double(p, from) {
  const half = p.out.splice(from).join('');
  p.write(`${half}<g transform="translate(${p.W} 0) scale(-1 1)">${half}</g>`);
  return null;
}

/** "scatter 12 pine 5 70 90 20 14 green": so many of a thing within X Y W H, larger towards the front. */
function scatter(p, it, g, put) {
  const kind = it.words.map((w) => (PLACED.has(w) || w === 'cloud' ? w : ALIASES[w] || (w.endsWith('s') && PLACED.has(w.slice(0, -1)) ? w.slice(0, -1) : null))).find((w) => w && (PLACED.has(w) || w === 'cloud'));
  if (!kind) return;
  const [count = 8, x = 5, y = 60, w = 90, h = 30, size = 12] = it.n, n = Math.min(MOST_COPIES, Math.max(1, count), p.copies);
  p.copies -= n;
  const spots = Array.from({ length: n }, (_, k) => ({ x: x + ((k * 0.618034 + p.rnd() * 0.25) % 1) * w, y: y + ((k + 0.5 * p.rnd()) / n) * h }));
  for (const s of spots.sort((a, b) => a.y - b.y)) {
    const near = h > 4 && !OPEN_AIR.has(kind) ? 0.6 + 0.8 * ((s.y - y) / h) : 1;
    put({ name: kind, spoken: kind, n: [s.x, s.y, size * near * p.between(0.8, 1.2)], colours: it.colours.length ? [it.colours[Math.floor(p.rnd() * it.colours.length)]] : [], words: [...it.words.filter((v) => v !== kind), ...(p.rnd() < 0.5 ? ['flip'] : [])], label: '' });
  }
}

// Furniture that he places by himself when a room is asked for: the model need not know the names.
const HIS = new Set(['fir', 'oak', 'ship', 'daisy', ...Object.keys(rooms.HOME)]);
/** What the model may write, in as few words as will do. */
const GUIDE = `One line, items apart by |, from back to front. X Y are percent of the picture (for things on the ground Y is their feet), SIZE percent of its height. Colours by name or #hex.
sky day|dawn|sunset|dusk|night|storm|winter|space|underwater, paper COLOUR (instead of a sky), sun X Y SIZE, moon X Y SIZE, stars N, clouds N, cloud X Y SIZE, aurora, rainbow, rain, snow, fog Y
mountains Y, hills Y, dunes Y, ground Y, beach Y, sea Y, lake X Y WIDTH, river X Y, road X Y, city Y, forest Y SIZE pine, grass Y, flowers Y, floor Y, street Y
THING X Y SIZE COLOUR flip: ${[...PLACED].filter((k) => !HIS.has(k)).join(' ')}. People: woman 40 90 40 red long blond hair, also man girl boy, old, beard, dark skin, wave, hat, glasses riding:horse|bicycle, sitting:bench|sofa|chair, holding:balloon|umbrella|book, playing:guitar, kicking, running, dancing, sitting (thing included). Animals: asleep, lying, walking. An animal sits on branch or roof when both have the same X Y
scatter N THING X Y W H SIZE
circle X Y R COLOUR, oval X Y RX RY, box X Y W H, blob COLOUR X Y X Y ... (smooth), poly, line WIDTH X Y X Y ..., brush ink|pencil|marker|chalk WIDTH X Y ..., glow X Y R, add soft, flat, faint, and straight for a line with corners
text X Y SIZE "words", frame left|right (leaves close by), shafts (sunbeams), mirror ... mirror (both sides alike), medium watercolour|ink|pencil|pastel|chalk|flat|papercut|neon|colouring|blueprint`;

module.exports = { paint, count, readItem, GUIDE, ITEMS, PLACED, ALIASES, MEDIUM, MOST_ITEMS };
