// A small drawing of every dish, made from what is in it: what lies below, what is cut on top, and the main thing last.
// The arrangement belongs to the dish, so that it looks the same every time.

// How a food lies on a plate: [shape, color, second color]. What is not here (oil, spices, garlic) cannot be seen.
const LOOKS = {
  rice: ['grain', '#fffaf0', '#efe3cb'], couscous: ['grain', '#f0d28a', '#dcb565'], quinoa: ['grain', '#ead6a6', '#c07b52'], lentils: ['grain', '#b2763e', '#8d5527'],
  pasta: ['strand', '#f4cf74', '#e0ac4b'], 'egg noodles': ['strand', '#f6d98c', '#dfae52'], 'rice noodles': ['strand', '#fbf4e6', '#e2d3b8'], gnocchi: ['bean', '#f8e3ae', '#e0b96f'],
  bread: ['toast', '#c98743', '#f4dcab'], 'burger buns': ['flat', '#cf8238', '#eeb067'], 'flour tortillas': ['flat', '#d9b27a', '#f6e6c4'], 'corn tortillas': ['flat', '#d79a35', '#f7d17e'], naan: ['flat', '#cf9650', '#f5dcae'], pita: ['flat', '#d3a464', '#f4e0b9'],
  chickpeas: ['bean', '#e3b05e', '#c68b3b'], 'black beans': ['bean', '#4a2f3b', '#2f1c26'], 'kidney beans': ['bean', '#96352f', '#6b211e'], 'white beans': ['bean', '#f7ecd2', '#dccba4'], corn: ['bit', '#ffcf47', '#eda920'], peas: ['bit', '#79bd4a', '#569333'],
  'chicken breast': ['slab', '#c98945', '#f2cf9b'], 'chicken thighs': ['slab', '#b9722f', '#e7b878'], 'sirloin steak': ['slab', '#6f3b2b', '#c4604f'], 'pork chops': ['slab', '#b5713f', '#eec09a'], 'pork tenderloin': ['coin', '#a9653a', '#f0c3a4'],
  salmon: ['slab', '#ef7d52', '#ffb08d'], cod: ['slab', '#e6cfa4', '#fff8ea'], tilapia: ['slab', '#dfbf8c', '#fff5e2'], tuna: ['crumb', '#d99d88', '#c07f69'], 'ground beef': ['crumb', '#8f5234', '#6d3a23'], 'ground turkey': ['crumb', '#c08a5c', '#9c683f'], 'ground pork': ['crumb', '#b57850', '#8f5835'],
  'Italian sausage': ['coin', '#8b3f24', '#c96f49'], bacon: ['strip', '#b63c2b', '#f2b79b'], shrimp: ['curl', '#f58a5f', '#ffd3bd'], eggs: ['egg', '#fffdf5', '#ffb62e'], tofu: ['cube', '#e2ae62', '#fff2cd'], paneer: ['cube', '#e6c58b', '#fffaf0'], feta: ['crumb', '#fffdf6', '#e8dfca'],
  spinach: ['leaf', '#3f8644', '#64a852'], kale: ['leaf', '#2f6f45', '#4e9358'], 'romaine lettuce': ['leaf', '#6fae44', '#a7d36a'], basil: ['leaf', '#3c8c3f', '#6cb653'], 'bok choy': ['leaf', '#5da04b', '#d6e8b4'], cilantro: ['sprig', '#4f9a45'], parsley: ['sprig', '#3f8a3d'], cabbage: ['shred', '#b9d683', '#e7efc6'],
  tomato: ['coin', '#d93621', '#ff7a5a'], 'cherry tomatoes': ['coin', '#dc2f22', '#ff8a68'], mushrooms: ['cap', '#b48358', '#ead3b2'], broccoli: ['floret', '#3f8b40', '#64ad52'], cauliflower: ['floret', '#e9ddbd', '#fffaec'], 'green beans': ['stick', '#5a9e41', '#7bbc58'], asparagus: ['stick', '#5b9442', '#8bbd5f'],
  'butternut squash': ['cube', '#ee8f24', '#ffb751'], 'bell pepper': ['strip', '#e63a25', '#ff7a55'], cucumber: ['coin', '#5f9f43', '#e6f4c6'], zucchini: ['coin', '#4f8c3a', '#eef2bd'], eggplant: ['coin', '#553059', '#eedcb0'], carrot: ['coin', '#f07c1f', '#ffab55'], potato: ['cube', '#dfa945', '#f9dc8e'], 'sweet potato': ['cube', '#e56f1f', '#ff9a4c'],
  onion: ['ring', '#cf9cc6', '#fbeef6'], 'green onion': ['ring', '#5fa547', '#dff0bf'], avocado: ['moon', '#6f9c3d', '#c5da78'], lemon: ['wedge', '#f6c61d', '#fff0a0'], lime: ['wedge', '#7fb637', '#dcefa0'], olives: ['ring', '#3d2f3f', '#7b5a63'],
  cheddar: ['shred', '#ffab2e', '#ffc966'], mozzarella: ['shred', '#fff6df', '#f0dcb2'], parmesan: ['shred', '#fbe9b8', '#ecd08a'], yogurt: ['dollop', '#fffdf8'], 'sour cream': ['dollop', '#fffdf8'], tahini: ['dollop', '#eed8a8'], salsa: ['dollop', '#dc4a2c'], cashews: ['moon', '#d9b06c', '#f3dba8'], peanuts: ['bit', '#d6a35b', '#b97f3a'], 'sesame seeds': ['seed', '#f7e6bd'],
};
// What the rest lies in. The first one that a dish has gives the color.
const SAUCES = [['red curry paste', '#ec8f55'], ['curry powder', '#eab54b'], ['garam masala', '#e28b45'], ['crushed tomatoes', '#d24a2b'], ['coconut milk', '#f8e5bb'], ['heavy cream', '#f6e2b8'], ['vegetable broth', '#e9bf74'], ['chicken broth', '#efcb7c'], ['soy sauce', '#a8653a'], ['peanut butter', '#cf9550']];
const BELOW = new Set(['grain', 'strand', 'flat', 'toast']), LAST = new Set(['slab', 'egg', 'curl', 'dollop']), GARNISH = new Set(['sprig', 'seed', 'wedge']);
const MANY = { grain: 210, strand: 34, flat: 1, toast: 2, bean: 22, bit: 26, crumb: 26, cube: 13, coin: 9, strip: 9, stick: 9, leaf: 11, shred: 26, floret: 7, cap: 8, ring: 9, moon: 5, wedge: 2, slab: 4, egg: 2, curl: 6, dollop: 2, sprig: 7, seed: 40 };

/** An egg lies there whole only when it is fried or boiled; beaten it is scrambled, or cannot be seen in the sauce or the crumbs. */
function eggs(steps = []) {
  const text = steps.join(' ');
  if (/\bscrambl\w+|\bstir the eggs\b|\bomelet|\bfrittata/i.test(text) || /\bpour (?:the eggs|them) over\b|\beggs are set\b/i.test(text)) return ['crumb', '#fbd968', '#eab63f'];
  return /\b(?:beat|whisk|beaten|dip|mix|combine)\b[^.]*\beggs?\b|\beggs?\b[^.]*\b(?:beaten|breadcrumbs)\b/i.test(text) ? null : LOOKS.eggs;
}
export function plate(recipe) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 260;
  canvas.setAttribute('aria-hidden', 'true');
  const c = canvas.getContext('2d');
  let seed = 31 + recipe.id * 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), between = (a, b) => a + rand() * (b - a);
  const round = (x, y, w, h, color) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, w, h, 0, 0, Math.PI * 2); c.fill(); };
  const box = (w, h, r, color) => { c.fillStyle = color; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, r); c.fill(); };
  const line = (color, width, ...points) => {
    c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.beginPath(); c.moveTo(points[0], points[1]);
    if (points.length > 4) c.quadraticCurveTo(...points.slice(2)); else c.lineTo(points[2], points[3]);
    c.stroke();
  };
  const SHAPES = {
    grain: (a, b) => round(0, 0, 4.6, 2.3, rand() > 0.3 ? a : b),
    seed: (a) => round(0, 0, 2.6, 1.6, a),
    strand: (a, b) => { const l = between(26, 46), bend = between(-26, 26); line(b, 7, -l, 1.5, 0, bend + 1.5, l, 1.5); line(a, 5, -l, 0, 0, bend, l, 0); },
    flat: (a, b) => { round(0, 2, 84, 80, '#6b452533'); round(0, 0, 83, 79, a); round(0, -1, 78, 74, b); for (let i = 0; i < 9; i++) round(between(-54, 54), between(-50, 50), between(3, 8), between(2, 6), `${a}66`); },
    toast: (a, b) => { box(76, 72, 16, a); box(66, 62, 12, b); },
    bean: (a, b) => { round(1, 1.6, 8.6, 6.6, b); round(0, 0, 8.4, 6, a); round(-2.4, -2, 3.2, 1.5, '#ffffff4d'); },
    bit: (a, b) => { round(0.6, 1, 5.6, 5, b); round(0, 0, 5.3, 4.6, a); round(-1.4, -1.4, 1.7, 1.1, '#ffffff66'); },
    crumb: (a, b) => { const w = between(6, 10); round(1, 1.6, w, w * 0.72, b); round(0, 0, w * 0.94, w * 0.66, a); },
    cube: (a, b) => { box(21, 19, 5, a); c.translate(-1, -1.6); box(17, 14, 4, b); },
    coin: (a, b) => { round(0, 0, 13, 12, a); round(0, -0.6, 10.4, 9.4, b); for (let i = 0; i < 5; i++) round(5.4 * Math.cos(i * 1.26), 4.8 * Math.sin(i * 1.26), 1.3, 0.9, `${a}88`); },
    strip: (a, b) => { const bend = between(-9, 9); line(a, 8, -17, 0, 0, bend, 17, 0); line(b, 2.6, -14, -1.5, 0, bend - 1.5, 14, -1.5); },
    stick: (a, b) => { const bend = between(-6, 6); line(a, 6.4, -23, 0, 0, bend, 23, 0); line(b, 2, -19, -1.4, 0, bend - 1.4, 19, -1.4); },
    leaf: (a, b) => { c.fillStyle = rand() > 0.5 ? a : b; c.beginPath(); c.moveTo(-23, 0); c.quadraticCurveTo(-4, -17, 23, 0); c.quadraticCurveTo(-4, 17, -23, 0); c.fill(); line('#ffffff55', 1.3, -18, 0, 16, 0); },
    sprig: (a) => { for (const [x, y] of [[0, -5], [-5, 1], [5, 1], [0, 3]]) round(x, y, 4.2, 3.4, a); round(-1, -5, 1.4, 1, '#ffffff66'); },
    shred: (a, b) => line(rand() > 0.4 ? a : b, 3, -8, 0, 0, between(-5, 5), 8, 0),
    floret: (a, b) => { line('#c3d79a', 7, 0, 3, 0, 16); for (const [x, y, r] of [[-8, 0, 8.5], [8, 0, 8.5], [0, -6, 10], [0, 3, 8]]) round(x, y, r, r * 0.9, a); for (const [x, y] of [[-8, -3], [6, -4], [0, -10], [-1, -1]]) round(x, y, 3.4, 2.8, b); },
    cap: (a, b) => { c.fillStyle = b; c.beginPath(); c.roundRect(-4, -2, 8, 14, 3); c.fill(); c.fillStyle = a; c.beginPath(); c.arc(0, 0, 13, Math.PI, 0); c.quadraticCurveTo(0, 6, -13, 0); c.fill(); round(0, -1, 9, 2.6, b); },
    ring: (a, b) => { const r = between(5.5, 9); c.strokeStyle = b; c.lineWidth = 4.6; c.beginPath(); c.ellipse(0, 0, r, r * 0.86, 0, 0, 7); c.stroke(); c.strokeStyle = a; c.lineWidth = 2.2; c.stroke(); },
    moon: (a, b) => { c.beginPath(); c.arc(0, 0, 20, 0.35, Math.PI - 0.35); c.quadraticCurveTo(0, 6, 18.8, 6.8); c.fillStyle = a; c.fill(); c.beginPath(); c.arc(0, -1.4, 17.4, 0.4, Math.PI - 0.4); c.quadraticCurveTo(0, 6, 16, 5.4); c.fillStyle = b; c.fill(); },
    wedge: (a, b) => { c.fillStyle = a; c.beginPath(); c.arc(0, 0, 21, 0, Math.PI); c.fill(); c.fillStyle = b; c.beginPath(); c.arc(0, 0, 17, 0, Math.PI); c.fill(); for (const x of [0.52, 1.05, 1.57, 2.09, 2.62]) line(`${a}aa`, 1.6, 0, 1, 15 * Math.cos(x), 15 * Math.sin(x)); },
    slab: (a, b) => { box(58, 27, 11, a); c.translate(0, -2); box(52, 20, 9, b); for (const x of [-15, 0, 15]) line(`${a}bb`, 2.6, x - 4, -7, x + 4, 7); },
    egg: (a, b) => { round(1, 2, 32, 26, '#6b452526'); round(0, 0, 31, 25, a); round(9, 5, 18, 15, a); round(1, -1, 11.5, 11, b); round(-3, -5, 3.6, 2.4, '#ffffffaa'); },
    curl: (a, b) => { c.strokeStyle = a; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, 13, 0.5, 4.6); c.stroke(); c.strokeStyle = b; c.lineWidth = 2; for (let i = 0.9; i < 4.4; i += 0.6) { c.beginPath(); c.moveTo(9 * Math.cos(i), 9 * Math.sin(i)); c.lineTo(17 * Math.cos(i), 17 * Math.sin(i)); c.stroke(); } round(5, -14, 6, 3.4, a); },
    dollop: (a) => { round(1, 2, 20, 15, '#6b452522'); round(0, 0, 19, 14, a); round(-3, -3, 9, 5, '#ffffff88'); },
  };
  c.translate(130, 130);
  round(0, 3, 124, 122, '#00000014');
  round(0, 0, 124, 124, '#d8d2c4');
  round(0, -2, 122, 121, '#fffdf6');
  round(0, 0, 99, 98, '#e9e3d5');
  round(0, 1.5, 97, 96, '#fbf7ec');
  const seen = recipe.foods.filter((f) => LOOKS[f]).map((f) => [f, f === 'eggs' ? eggs(recipe.steps) : LOOKS[f]]).filter(([, l]) => l).map(([f, l]) => [f, ...l]), flat = seen.some(([, shape]) => shape === 'flat' || shape === 'toast');
  const sauce = !flat && SAUCES.find(([f]) => recipe.foods.includes(f));
  if (sauce) { round(0, 1, 86, 84, sauce[1]); round(-8, -8, 64, 58, '#ffffff1c'); }
  const layer = ([, shape]) => (BELOW.has(shape) ? 0 : GARNISH.has(shape) ? 3 : LAST.has(shape) ? 2 : 1);
  const tops = seen.filter((x) => layer(x) === 1), few = Math.min(1, 3.2 / Math.max(1, tops.length));
  const put = (draw, a, b, r, turn, large) => {
    const at = rand() * Math.PI * 2, far = Math.sqrt(rand()) * r;
    c.save();
    c.translate(far * Math.cos(at), far * Math.sin(at));
    c.rotate(turn);
    if (large) c.scale(large, large);
    draw(a, b);
    c.restore();
  };
  for (const stage of [0, 1, 2, 3]) {
    const now = seen.filter((x) => layer(x) === stage);
    // Cut things lie mixed; one kind after the other would bury the first.
    const todo = now.flatMap(([, shape, a, b]) => Array.from({ length: Math.max(1, Math.round(MANY[shape] * (stage === 1 ? few * 1.25 : 1))) }, (_, i) => [i / MANY[shape] + rand() * 0.3, shape, a, b])).sort((x, y) => (stage === 1 ? x[0] - y[0] : 0));
    for (const [, shape, a, b] of todo) {
      const still = shape === 'flat' || shape === 'toast', firm = shape === 'slab' || shape === 'wedge' || shape === 'dollop';
      if (!still && shape !== 'grain' && shape !== 'seed' && shape !== 'shred') { c.shadowColor = '#4a2c1055'; c.shadowBlur = 5; c.shadowOffsetY = 3; }
      put(SHAPES[shape], a, b, shape === 'flat' ? 4 : shape === 'toast' ? 26 : stage === 3 && shape === 'wedge' ? 66 : shape === 'egg' ? 40 : firm ? 44 : shape === 'grain' || shape === 'strand' ? (shape === 'strand' ? 50 : 78) : flat ? 58 : 70, firm ? between(-0.5, 0.5) : rand() * 6.3);
      c.shadowColor = 'transparent';
    }
  }
  return canvas;
}
