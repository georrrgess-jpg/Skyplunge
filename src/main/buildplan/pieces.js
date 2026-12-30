'use strict';
// The ten things that Bob can plan by heart, worked out anew for every size: nothing here costs anything, and each measure
// fits the next. All in millimetres; x to the right, y up, z to whoever stands in front of it.
const { Bench } = require('./bench');
const { SIZES } = require('./stock');

const EYES = 'Wear safety glasses, and a dust mask when you sand.', HAIR = 'Keep fingers, sleeves and hair away from the blade, and unplug a saw before you change it.', KIDS = 'Round off corners that a child could run into.';
const PILOT = (b) => (b.u.inches ? 'Drill 1/8" holes first' : 'Drill 3 mm holes first');

/** A row of planks that fill a width, with gaps as they come out. @returns [{ at: middle, wide }] */
function planks(total, wide, gap) {
  const n = Math.max(1, Math.round((total + gap) / (wide + gap))), real = n > 1 ? (total - n * wide) / (n - 1) : 0;
  if (n > 1 && (real < 1.5 || real > gap * 2.4)) { const w = (total - (n - 1) * gap) / n; return Array.from({ length: n }, (_, i) => ({ at: -total / 2 + w / 2 + i * (w + gap), wide: w })); } // sawn to a width that fits
  return Array.from({ length: n }, (_, i) => ({ at: n > 1 ? -total / 2 + wide / 2 + i * (wide + real) : 0, wide: n > 1 ? wide : total }));
}

function bookshelf(o) {
  const b = new Bench(o), { t, u } = b, { w, h, d } = o, thin = b.sizes.thin, deep = d - thin, inner = w - 2 * t, kick = u.round(Math.min(60, h * 0.06)), cells = Math.max(1, Math.ceil(inner / 900)), cell = (inner - (cells - 1) * t) / cells;
  const z = thin / 2, rows = o.shelves || Math.max(1, Math.round((h - kick - 2 * t) / 330) - 1), clear = (h - kick - 2 * t - rows * t) / (rows + 1);
  const height = (i) => kick + t + (i + 1) * clear + i * t + t / 2;
  b.step('Mark the two sides', `Lay the sides next to each other and mark the shelves on both at once, so that they end up level. The first one starts ${u.len(kick + t + clear)} from the floor, and each next one ${u.len(clear + t)} higher.`);
  const sides = [-1, 1].map((s) => b.board('Side', { long: h, wide: deep, lie: 'yzx', at: [s * (w - t) / 2, h / 2, z], from: [s, 0, 0] }));
  b.step('Fix the bottom and the foot board', `Glue and screw the bottom between the sides, ${u.len(kick)} up. Then the foot board under its front edge.`);
  const bottom = b.board('Bottom', { long: inner, wide: deep, at: [0, kick + t / 2, z], from: [0, 0, 1] });
  const foot = b.board('Foot board', { long: inner, wide: kick, lie: 'xyz', at: [0, kick / 2, d / 2 - t * 1.5], from: [0, 0, 1] });
  b.join(sides, [bottom, foot]);
  b.step('Fix the top', 'The top goes between the sides as well, level with their ends. Measure both diagonals: when they are equal, it is square.');
  const top = b.board('Top', { long: inner, wide: deep, at: [0, h - t / 2, z], from: [0, 1, 0] });
  b.join(sides, top);
  let ups = [];
  if (cells > 1) {
    b.step(cells > 2 ? 'Put in the uprights' : 'Put in the upright', `Shelves longer than ${u.inches ? '36"' : '90 cm'} sag under books, so ${cells > 2 ? 'uprights carry them' : 'an upright carries them in the middle'}.`);
    ups = Array.from({ length: cells - 1 }, (_, i) => b.board('Upright', { long: h - kick - 2 * t, wide: deep, lie: 'yzx', at: [-inner / 2 + (i + 1) * cell + (i + 0.5) * t, kick + t + (h - kick - 2 * t) / 2, z], from: [0, 0, 1] }));
    b.join([bottom, top], ups);
  }
  b.step(rows > 1 ? `Put in the ${rows} shelves` : 'Put in the shelf', `Start at the bottom${cells > 1 ? ' and go from left to right: the left end of a shelf is held by slanted screws from below, as nobody gets through the upright there any more' : ''}. ${PILOT(b)}, or the ends of the shelves split.`);
  const shelves = [];
  for (let i = 0; i < rows; i++) for (let c = 0; c < cells; c++) shelves.push(b.board('Shelf', { long: cell, wide: deep, at: [-inner / 2 + cell / 2 + c * (cell + t), height(i), z], from: [0, 0, 1] }));
  b.join(sides, shelves);
  for (const up of ups) b.join(up, shelves.filter((s) => s.at[0] < up.at[0])).join(shelves.filter((s) => s.at[0] > up.at[0]), up, 'pocket');
  b.step('Nail on the back', `Lay it on its front. The back makes it stiff: put it on square, with a nail every ${u.len(u.inches ? 152.4 : 150)}.`);
  const back = b.piece('Back', { long: h, wide: w, thick: thin, lie: 'yxz', at: [0, h / 2, -d / 2 + thin / 2], stock: 'thin', from: [0, 0, -1] });
  b.join(back, [...sides, top, bottom, ...ups], 'nail');
  b.also('Anti-tip strap with a screw for your wall', 1);
  return b.finish({ id: 'bookshelf', title: 'Bookshelf', about: `${rows + 1} rows of books, each ${u.say(u.inches ? clear : Math.floor(clear / 10) * 10)} high.`, safety: [`Fix it to the wall with the strap: a full bookshelf that tips over is dangerous${h > 1200 ? ', all the more at this height' : ''}.`, EYES, HAIR], notes: ['What your wall can hold I cannot judge. For plasterboard, use a stud or a hollow-wall anchor.'] });
}

function wallshelf(o) {
  const b = new Bench(o), { t } = b, { w, h, d } = o, wide = Math.min(h - t, 120), n = Math.max(2, Math.ceil(w / 700)), inset = Math.min(90, w * 0.12);
  b.step('Fix the rail', `The rail goes under the back edge of the shelf and carries the screws to the wall. Glue it, and screw down through the shelf.`);
  const rail = b.board('Rail', { long: w - 2 * inset + t, wide, lie: 'xyz', at: [0, h - t - wide / 2, -d / 2 + t / 2], from: [0, 0, -1] });
  const shelf = b.board('Shelf', { long: w, wide: d, at: [0, h - t / 2, 0], from: [0, 1, 0] });
  b.join(shelf, rail);
  b.step(`Put on the ${n === 2 ? 'two' : n} brackets`, 'Saw one corner off each bracket. Screw through the rail and the shelf into them.');
  const deep = d * 0.82 - t, high = h - t, cut = 0.25;
  const brackets = Array.from({ length: n }, (_, i) => b.board('Bracket', { long: high, wide: deep, lie: 'yzx', at: [-w / 2 + inset + ((w - 2 * inset) * i) / (n - 1), high / 2, -d / 2 + t + deep / 2], from: [0, 0, 1], note: 'one corner sawn off', points: [[high / 2, -deep / 2], [high / 2, deep / 2], [high / 2 - high * cut, deep / 2], [-high / 2, -deep / 2 + deep * cut], [-high / 2, -deep / 2]] }));
  b.join([rail, shelf], brackets);
  b.step('Hang it up', `Hold it to the wall with a level on it, mark through the rail, and drill. Use at least ${n} screws, each into a stud or a plug that suits your wall.`);
  b.also('Screws and plugs that suit your wall', n + 1);
  return b.finish({ id: 'wallshelf', title: 'Wall shelf', about: `A shelf on ${n} brackets, with a rail that takes the screws.`, tools: ['Spirit level'], safety: ['Look for cables and pipes before you drill into a wall. A detector costs little.', EYES], notes: ['How much your wall can hold I cannot judge: it depends on what it is made of. Ask in the shop for the right plugs, and do not hang it over a bed.'] });
}

/** Four legs, a frame under the top, and the top: a desk, a table */
function table(o, { id, title, about }) {
  const b = new Bench(o), { t, u } = b, { w, h, d } = o, big = Math.max(w, d) > 700 && h > 350, [leg] = big ? b.sizes.post : b.sizes.small, inset = Math.min(u.inches ? 38.1 : 40, d * 0.06), high = Math.min(u.inches ? 3.5 * 25.4 : 100, u.round(h * 0.2)), X = w / 2 - inset - leg / 2, Z = d / 2 - inset - leg / 2, long = 2 * X - leg, short = 2 * Z - leg, y = h - t - high / 2;
  b.step('Make the two ends', `Join two legs with a short rail, twice. The rails sit level with the tops of the legs, with pocket screws from the inside. Let the glue dry.`);
  const legs = [], ends = [];
  for (const s of [-1, 1]) {
    const pair = [-1, 1].map((f) => b.stick('Leg', { long: h - t, wide: leg, thick: leg, lie: 'yxz', at: [s * X, (h - t) / 2, f * Z], from: [s, 0, 0] }));
    const rail = b.board('Short rail', { long: short, wide: high, lie: 'zyx', at: [s * X, y, 0], from: [s, 0, 0] });
    legs.push(...pair);
    ends.push(rail);
    b.join(rail, pair, 'pocket', { n: 2 });
  }
  b.step('Join the ends with the long rails', 'Stand it on a flat floor while the glue dries, so that it does not wobble later.');
  const rails = [-1, 1].map((f) => b.board('Long rail', { long, wide: high, lie: 'xyz', at: [0, y, f * Z], from: [0, 0, f] }));
  b.join(rails, legs, 'pocket', { n: 2 });
  if (long > 900) {
    b.step('Put in the cross rail', `A top that is longer than ${u.inches ? '36"' : '90 cm'} sags without it.`);
    const n = Math.ceil(long / 900) - 1, across = 2 * Z - t, cross = Array.from({ length: n }, (_, i) => b.board('Cross rail', { long: across, wide: high, lie: 'zyx', at: [-long / 2 + (long * (i + 1)) / (n + 1), y, 0], from: [0, -1, 0] }));
    b.join(rails, cross);
  }
  b.step('Fix the top', `Lay the top on its face and the frame upside down on it, ${u.len(u.round(inset))} in from every edge. Screw it on with small brackets, not glue: wood gets wider and narrower with the seasons.`);
  b.board('Top', { long: w, wide: d, at: [0, h - t / 2, 0], from: [0, 1, 0] });
  b.also(u.inches ? 'Table-top brackets with 5/8" screws' : 'Table-top brackets with 16 mm screws', 2 * Math.ceil(w / 500) + 2);
  return b.finish({ id, title, about, safety: [EYES, HAIR, KIDS], notes: [h > 600 ? 'It is made for work and meals. How much more it can carry I cannot judge: do not stand on it.' : 'It is no seat: do not stand on it.'] });
}

function bench(o) {
  const b = new Bench(o), { u } = b, { w, h, d } = o, [thick, wide] = b.sizes.beam, seat = planks(d, wide, 8), inset = Math.min(150, w * 0.12), X = w / 2 - inset, leg = h - thick, deep = d - 2 * 15;
  b.step('Make the two pairs of legs', `Screw a cross bar to the top of two legs, twice. The legs stand ${u.len(u.round(deep))} apart, outer edge to outer edge.`);
  const legs = [], bars = [];
  for (const s of [-1, 1]) {
    const pair = [-1, 1].map((f) => b.stick('Leg', { long: leg, wide, thick, lie: 'yzx', at: [s * X, leg / 2, f * (deep - wide) / 2], from: [s, 0, 0] })), bar = b.stick('Cross bar', { long: deep, wide, thick, lie: 'zyx', at: [s * (X - thick), leg - wide / 2, 0], from: [-s, 0, 0] });
    legs.push(...pair);
    bars.push(bar);
    b.join(bar, pair, 'screw', { n: 2 });
  }
  b.step('Join them with the long rail', 'It runs in the middle, under the seat, from one cross bar to the other. It keeps the bench from rocking.');
  const rail = b.stick('Long rail', { long: 2 * (X - thick) - thick, wide, thick, lie: 'xyz', at: [0, leg - wide / 2, 0], from: [0, -1, 0] });
  b.join(bars, rail, 'screw', { n: 2 });
  b.step(`Lay the ${seat.length} seat boards`, `Leave ${u.len(u.round(Math.max(2, seat.length > 1 ? seat[1].at - seat[0].at - seat[0].wide : 0)))} between them, so that rain runs off. Two screws at each end.`);
  const seats = seat.map((s) => b.stick('Seat board', { long: w, wide: s.wide, thick, rip: wide, at: [0, h - thick / 2, s.at], from: [0, 1, 0], ...(s.wide < wide - 0.6 && { note: 'sawn to this width' }) }));
  b.join(seats, bars, 'screw', { n: 1 });
  b.join(seats, legs, 'screw', { n: 1 });
  return b.finish({ id: 'bench', title: 'Bench', about: `Room for ${Math.max(1, Math.floor(w / 500))}, inside or in the garden.`, outside: true, finish: 'Outdoor oil', safety: ['Sit down slowly the first time, and listen for creaks.', EYES, HAIR], notes: ['I cannot test how much it holds. Use sound wood without large knots, and no screw less.'] });
}

function birdhouse(o) {
  const b = new Bench(o), { t, u } = b, { w, h, d } = o, inner = w - 2 * t, low = h * 0.8, hole = o.hole || (u.inches ? 1.25 * 25.4 : 32), lean = Math.atan2(h - low, d - t), long = d - t, slope = (h - low) / (d - t);
  const over = Math.min(50, d * 0.3), back = h + u.round(h * 0.28);
  b.step('Drill the way in', `Drill the hole of ${u.len(hole)} in the front, with its lower edge at least ${u.len(u.inches ? 5 * 25.4 : 125)} above the floor. No perch: it only helps cats and magpies.`);
  const y = Math.min(low - hole / 2 - 22, Math.max((u.inches ? 5 * 25.4 : 125) + t + hole / 2, low * 0.68)), front = b.board('Front', { long: low, wide: inner, lie: 'yxz', at: [0, low / 2, d / 2 - t / 2], from: [0, 0, 1], holes: [[y - low / 2, 0, hole / 2]], note: `hole of ${u.len(hole)}` });
  b.step('Fix the floor', `Drill four small holes in the floor for water to run out. Then fix it to the front.`);
  const floor = b.board('Floor', { long: inner, wide: d - 2 * t, at: [0, t / 2, 0], from: [0, 0, -1], note: 'four small holes' });
  b.join(front, floor, 'screw', { n: 2 });
  b.step('Fix the sides', `Their tops slope from ${u.len(h)} at the back to ${u.len(u.round(low))} at the front. Fix the left one with two screws near the top only: it turns on them, and you can clean the box in autumn.`);
  const sides = [-1, 1].map((s) => b.board('Side', { long: h, wide: d - t, lie: 'yzx', at: [s * (w - t) / 2, h / 2, t / 2], from: [s, 0, 0], note: 'top sawn at a slope', points: [[-h / 2, -(d - t) / 2], [h / 2, -(d - t) / 2], [low - h / 2, (d - t) / 2], [-h / 2, (d - t) / 2]] }));
  b.join(sides, [front, floor], 'screw', { n: 2 });
  b.step('Fix the back', 'It is longer than the box: the ends below and above take the screws that hold it to a tree or a wall.');
  const rear = b.board('Back', { long: back, wide: w, lie: 'yxz', at: [0, h - back / 2 + (back - h) / 2, -d / 2 + t / 2], from: [0, 0, -1] });
  b.join(rear, [...sides, floor], 'screw', { n: 2 });
  b.step('Put on the roof', `It reaches ${u.len(u.round(over * 0.8))} over the front. Seal the joint at the back with a strip of rubber.`);
  const length = long / Math.cos(lean) + over, m = [0, h - (slope * (length * Math.cos(lean))) / 2 + (t / 2) / Math.cos(lean), -d / 2 + t + (length * Math.cos(lean)) / 2];
  b.board('Roof', { long: length, wide: w + 2 * 15, lie: 'zxy', at: m, from: [0, 1, 0], turn: [(lean * 180) / Math.PI, 0, 0] });
  b.steps.at(-1).joints.push({ kind: 'screw', a: b.parts.at(-1).id, b: sides[0].id, at: [0, h - slope * long / 2, 0], dir: [0, -Math.cos(lean), -Math.sin(lean)], n: [0, -1, 0], look: [0, 1, 0], long: 50, text: '', places: [-1, 1].flatMap((s) => [0.25, 0.75].map((f) => [s * (w - t) / 2, h - slope * long * f + t / Math.cos(lean), -d / 2 + t + long * f])) });
  b.also('Strip of rubber, for the roof', 1);
  return b.finish({ id: 'birdhouse', title: 'Birdhouse', about: hole < 27 ? 'For small tits and wrens.' : hole < 31 ? 'For great tits and chickadees.' : hole < 40 ? 'For great tits, sparrows and nuthatches.' : 'For starlings.', size: [w, h, d], outside: true, finish: 'Water-based outdoor paint, outside only', tools: [`Hole saw or flat bit, ${u.len(hole)}`], safety: ['Clamp the front down before you drill the large hole.', EYES], notes: [`Hang it ${u.inches ? '6 to 12 feet' : '2 to 4 meters'} up, facing north to east, before spring.`, 'Leave the wood bare inside: no paint, no glue that smells.'] });
}

function planter(o) {
  const b = new Bench(o), { u } = b, { w, h, d } = o, t = b.sizes.planks[0][0], foot = b.sizes.small[0], stock = b.sizes.planks, lift = Math.min(30, h * 0.1), high = h - lift;
  const n = Math.max(1, Math.ceil(high / (stock.at(-1)[1] + 1))), row = (high - (n - 1) * 3) / n, plank = stock.find((s) => s[1] >= row - 0.6) || stock.at(-1), y = (i) => lift + row / 2 + i * (row + 3), note = row < plank[1] - 0.6 ? 'sawn to this width' : '';
  b.step('Make the two ends', `Screw ${n === 1 ? 'a short board' : `${n} short boards`} to two corner posts, twice. The posts end ${u.len(u.round(lift))} lower: those are the feet.`);
  const posts = [], ends = [];
  for (const s of [-1, 1]) {
    const pair = [-1, 1].map((f) => b.stick('Corner post', { long: h, wide: foot, thick: foot, lie: 'yxz', at: [s * (w / 2 - t - foot / 2), h / 2, f * (d / 2 - t - foot / 2)], from: [-s, 0, 0] }));
    const boards = Array.from({ length: n }, (_, i) => b.stick('Short board', { long: d - 2 * t, wide: row, rip: plank[1], thick: t, lie: 'zyx', at: [s * (w - t) / 2, y(i), 0], from: [s, 0, 0], note }));
    posts.push(...pair);
    ends.push(...boards);
    b.join(boards, pair, 'screw', { n: row > 90 ? 2 : 1 });
  }
  b.step('Join them with the long boards', 'Start with the lowest on each side, and check that it stands square.');
  const long = [-1, 1].flatMap((f) => Array.from({ length: n }, (_, i) => b.stick('Long board', { long: w, wide: row, rip: plank[1], thick: t, lie: 'xyz', at: [0, y(i), f * (d - t) / 2], from: [0, 0, f], note })));
  b.join(long, posts, 'screw', { n: row > 90 ? 2 : 1 });
  const bar = b.sizes.batten, wide = d - 2 * t;
  b.step('Put in the floor', `Two bars inside carry the floor boards. Leave ${u.len(u.inches ? 6.35 : 6)} or more between the boards, for the water.`);
  const bars = [-1, 1].map((f) => b.stick('Floor bar', { long: w - 2 * t - 2 * foot, wide: bar[1], thick: bar[0], lie: 'xyz', at: [0, lift + bar[1] / 2, f * (wide / 2 - bar[0] / 2)], from: [0, 1, 0] }));
  b.join(bars, long.filter((p) => Math.abs(p.at[1] - y(0)) < 0.01), 'screw', { n: Math.max(2, Math.ceil(w / 350)) });
  const across = w - 2 * t - 2 * foot, floor = planks(across, plank[1], 8).map((s) => b.stick('Floor board', { long: wide, wide: s.wide, rip: plank[1], thick: t, lie: 'zxy', at: [s.at, lift + bar[1] + t / 2, 0], from: [0, 1, 0], ...(s.wide < plank[1] - 0.6 && { note: 'sawn to this width' }) }));
  b.join(floor, bars, 'screw', { n: 1 });
  b.also('Pond liner or strong foil, with small holes', 1).also('Staples', 30);
  return b.finish({ id: 'planter', title: 'Planter box', about: `Holds about ${Math.round(((w - 2 * t) * (d - 2 * t) * (high - bar[1] - t)) / (u.inches ? 28.3e6 : 1e6))} ${u.inches ? 'cubic feet' : 'liters'} of soil.`, outside: true, finish: 'Outdoor oil', tools: ['Stapler'], safety: [EYES, HAIR], notes: ['Line it with foil before you fill it: wood in wet soil rots.', `Wet soil is heavy, ${u.inches ? 'about 95 pounds for each cubic foot' : 'about 1.5 kg for each liter'}. What a balcony can carry I cannot judge: ask the owner of the house.`] });
}

function frame(o) {
  const b = new Bench(o), { u, t } = b, { w, h } = o, wide = b.sizes.batten[1], lap = 5, [iw, ih] = [w - 2 * lap, h - 2 * lap], [W, H] = [iw + 2 * wide, ih + 2 * wide], strip = 12, y = H / 2;
  o.d = t + strip;
  const mitred = (long) => [[-long / 2, -wide / 2], [long / 2, -wide / 2], [long / 2 - wide, wide / 2], [-long / 2 + wide, wide / 2]];
  b.step('Saw the four sides', `Saw all ends at 45 degrees, and make each pair exactly the same length: otherwise the corners gape. Lay them together before you glue.`);
  const rails = [[-1, 0], [1, 180]].map(([s, a]) => b.stick('Top and bottom rail', { long: W, wide, thick: t, lie: 'xyz', at: [0, y + (s * (H - wide)) / 2, 0], from: [0, s, 0], turn: a ? [0, 0, a] : null, points: mitred(W), note: 'ends at 45 degrees' }));
  const posts = [[-1, -90], [1, 90]].map(([s, a]) => b.stick('Side rail', { long: H, wide, thick: t, lie: 'xyz', at: [(s * (W - wide)) / 2, y, 0], from: [s, 0, 0], turn: [0, 0, a], points: mitred(H), note: 'ends at 45 degrees' }));
  b.step('Glue the corners', 'Put glue on all eight ends, press the corners together with a band clamp or string, and measure both diagonals. Let it dry overnight.');
  for (const [r, s] of [[rails[0], posts[0]], [rails[0], posts[1]], [rails[1], posts[0]], [rails[1], posts[1]]]) b.steps.at(-1).joints.push({ kind: 'mitre', a: r.id, b: s.id, at: [(Math.sign(s.at[0]) * (W - wide)) / 2, y + (Math.sign(r.at[1] - y) * (H - wide)) / 2, 0], dir: [0, 0, 1], n: [0, 0, 1], look: [0, 0, 1], places: [], long: 0, text: '' });
  b.step('Glue strips on the back', `They leave a bed for the glass and the picture, ${u.len(lap)} behind the edge.`);
  const zs = -t / 2 - strip / 2;
  for (const s of [-1, 1]) b.stick('Long strip', { long: Math.max(W, H) - 2 * (wide - lap - strip) , wide: strip, thick: strip, lie: H >= W ? 'yxz' : 'xyz', at: H >= W ? [s * (iw / 2 + lap + strip / 2), y, zs] : [0, y + s * (ih / 2 + lap + strip / 2), zs], from: [0, 0, -1] });
  for (const s of [-1, 1]) b.stick('Short strip', { long: Math.min(iw, ih) + 2 * lap, wide: strip, thick: strip, lie: H >= W ? 'xyz' : 'yxz', at: H >= W ? [0, y + s * (ih / 2 + lap + strip / 2), zs] : [s * (iw / 2 + lap + strip / 2), y, zs], from: [0, 0, -1] });
  b.step('Put in glass, picture and back', 'Clean the glass on the inside. Then the picture, then the back board, and four small turning clips.');
  b.bought('Glass', { long: Math.max(w, h) - 2, wide: Math.min(w, h) - 2, thick: 2, lie: h >= w ? 'yxz' : 'xyz', at: [0, y, -t / 2 - 1], from: [0, 0, -1], look: 'glass' });
  b.piece('Back board', { long: Math.max(w, h) - 2, wide: Math.min(w, h) - 2, thick: 3, lie: h >= w ? 'yxz' : 'xyz', at: [0, y, -t / 2 - 5], from: [0, 0, -1], stock: 'thin' });
  b.also(`Glass or acrylic, 2 mm, ${u.size([w - 2, h - 2])}`, 1).also('Turning clips with screws', 4).also('Hook for the back', 1);
  return b.finish({ id: 'frame', title: 'Picture frame', about: `For a picture of ${u.size([w, h])}. Outside it is ${u.size([u.round(W), u.round(H)])}.`, size: [W, H, o.d], asks: [w, h], tools: ['Miter saw or miter box', 'Band clamp'], safety: ['Glass edges cut: wear gloves, and let the shop cut it for you.', EYES], notes: [] });
}

function box(o) {
  const b = new Bench(o), { t, u } = b, { w, h, d } = o, high = h - t, inner = d - 2 * t;
  b.step('Fix the short sides to the bottom', 'The bottom lies between all four sides. Glue and screw the short sides to its ends first.');
  const bottom = b.board('Bottom', { long: w - 2 * t, wide: inner, at: [0, t / 2, 0], from: [0, -1, 0] }), grip = [Math.min(90, d * 0.35), 28];
  const ends = [-1, 1].map((s) => b.board('Short side', { long: inner, wide: high, lie: 'zyx', at: [s * (w - t) / 2, high / 2, 0], from: [s, 0, 0], note: 'with a hole for your hand', holes: [[[-grip[0] / 2, high * 0.24], [grip[0] / 2, high * 0.24], [grip[0] / 2, high * 0.24 + grip[1]], [-grip[0] / 2, high * 0.24 + grip[1]]]] }));
  b.join(ends, bottom);
  b.step('Fix the long sides', 'They cover the ends of the short ones. Check that all the top edges are level.');
  const long = [-1, 1].map((f) => b.board('Long side', { long: w, wide: high, lie: 'xyz', at: [0, high / 2, f * (d - t) / 2], from: [0, 0, f] }));
  b.join(long, [...ends, bottom]);
  b.step('Make the lid', `Screw the two battens under the lid, ${u.len(u.round(t + 3))} in from its ends. They keep it flat and in its place.`);
  const lid = b.board('Lid', { long: w, wide: d, at: [0, h - t / 2, 0], from: [0, 1, 0] }), bat = b.sizes.batten, deep = inner - 6;
  const bats = [-1, 1].map((s) => b.stick('Batten', { long: deep, wide: bat[1], thick: bat[0], lie: 'zxy', at: [s * (w / 2 - t - 3 - bat[1] / 2), h - t - bat[0] / 2, 0], from: [0, 1, 0] }));
  b.join(bats, lid, 'screw', { n: Math.max(2, Math.ceil(deep / 200)) });
  return b.finish({ id: 'box', title: 'Storage box', about: `Holds about ${Math.round(((w - 2 * t) * inner * (high - t)) / (u.inches ? 28.3e6 : 1e6))} ${u.inches ? 'cubic feet' : 'liters'}.`, tools: ['Jigsaw, for the hand holes'], safety: ['For a toy box, leave the lid loose as here: a hinged lid can fall on fingers.', EYES, HAIR], notes: [] });
}

function stool(o) {
  const b = new Bench(o), { t, u } = b, { w, h, d } = o, two = h > 300, inner = w - 2 * t - 30, X = (inner + t) / 2, step = h / 2, half = d / 2, deep = d - 15;
  const side = two ? [[-deep / 2, 0], [deep / 2, 0], [deep / 2, step - t], [0, step - t], [0, h - t], [-deep / 2, h - t]] : [[-deep / 2, 0], [-deep * 0.18, 0], [0, (h - t) * 0.3], [deep * 0.18, 0], [deep / 2, 0], [deep / 2, h - t], [-deep / 2, h - t]];
  const H = h - t, points = side.map(([z, y]) => [y - H / 2, z]); // along its length, which stands
  b.step('Saw the two sides', two ? 'Draw the steps on one side, saw it, and use it to draw the other. Sand both together, so that they are the same.' : 'Saw a notch out of the foot of each side: on four points it does not rock.');
  const sides = [-1, 1].map((s) => b.board('Side', { long: H, wide: deep, lie: 'yzx', at: [s * X, H / 2, -7.5], from: [s, 0, 0], points, note: two ? 'sawn as steps' : 'with a notch below' }));
  b.step(two ? 'Join them with the two rails' : 'Join them with the rail', 'Glue and screw them between the sides. They keep it from folding up sideways.');
  const high = Math.min(90, step * 0.45), rails = two ? [b.board('Rail', { long: inner, wide: high, lie: 'xyz', at: [0, step - t - high / 2, deep / 2 - 7.5 - t / 2], from: [0, 0, 1] }), b.board('Rail', { long: inner, wide: high, lie: 'xyz', at: [0, H - high / 2, -7.5 - t / 2], from: [0, 0, 1] }), b.board('Rail', { long: inner, wide: high, lie: 'xyz', at: [0, H - high / 2, -deep / 2 - 7.5 + t / 2], from: [0, 0, -1] })] : [b.board('Rail', { long: inner, wide: high, lie: 'xyz', at: [0, H - high / 2, -7.5], from: [0, -1, 0] })];
  if (two) b.steps.at(-1).title = 'Join them with the three rails';
  b.join(sides, rails, 'screw', { n: 2 });
  b.step(two ? 'Fix the two steps' : 'Fix the top', `Glue and screw them down into the sides and the rails. ${two ? 'Start with the lower one.' : 'It reaches over the sides a little.'}`);
  const treads = two ? [b.board('Step', { long: w, wide: half, at: [0, step - t / 2, d / 4], from: [0, 1, 0] }), b.board('Step', { long: w, wide: half + 15, at: [0, h - t / 2, -d / 4 + 7.5], from: [0, 1, 0] })] : [b.board('Top', { long: w, wide: d, at: [0, h - t / 2, 0], from: [0, 1, 0] })];
  b.join(treads, [...sides, ...rails]);
  // The lower step lies on the notch of the sides, not on their top.
  if (two) b.join(treads[0], sides.map((p) => ({ ...p, at: [p.at[0], (step - t) / 2, deep / 4 - 7.5], size: [t, step - t, deep / 2] })));
  b.also('Anti-slip tape', two ? 2 : 1, 'strips').also('Felt or rubber pads', 4);
  return b.finish({ id: 'stool', title: 'Step stool', about: two ? `Two steps, ${u.say(u.inches ? step : Math.round(step / 10) * 10)} each.` : 'One firm step, or a low seat.', safety: ['Try it with your weight close to the floor first, holding on to something.', EYES, HAIR], notes: ['How much weight it holds I cannot test. Use sound wood or plywood, glue every joint, and never put it on a table or a ladder.'] });
}

/** What he knows by heart. `order` is how people say its sizes, `ask` what he suggests, `usual` in centimetres and in inches, `least` and `most` in mm */
const KNOWN = {
  bookshelf: { make: bookshelf, say: 'book ?(?:shel(?:f|ves)|cases?|racks?)|shelving unit|set of shelves|shelves|shelf unit|display shel(?:f|ves)', order: 'whd', usual: { cm: [800, 1800, 280], in: [32, 72, 12] }, least: [300, 400, 150], most: [2400, 2400, 500], woods: ['pine', 'plywood', 'oak', 'mdf'] },
  wallshelf: { make: wallshelf, say: '(?:wall|floating|hanging|single|small) ?(?:mounted )?shel(?:f|ves)|shelf(?: on (?:the|my) wall| for (?:the|my) wall)?', order: 'wdh', usual: { cm: [800, 180, 200], in: [32, 7, 8] }, least: [250, 110, 100], most: [2400, 400, 400], woods: ['pine', 'plywood', 'oak'] },
  desk: { make: (o) => table(o, { id: 'desk', title: 'Desk', about: 'Four legs, a frame, and a top with room for your knees.' }), say: '(?:computer |writing |standing |work )?desks?|work ?tables?', order: 'wdh', usual: { cm: [1400, 740, 700], in: [55, 29, 28] }, least: [600, 500, 400], most: [2400, 1150, 1200], woods: ['pine', 'plywood', 'oak'] },
  table: { make: (o) => table(o, { id: 'table', title: 'Table', about: o.h > 600 ? `Room for ${Math.max(2, 2 * Math.floor(o.w / 600) + (o.d >= 800 ? 2 : 0))}.` : 'Low, for the sofa.' }), say: '(?:simple |small |dining |kitchen |side |coffee |bedside |end |garden )?tables?', order: 'wdh', usual: { cm: [1200, 740, 750], in: [48, 29, 30] }, low: { cm: [1000, 420, 550], in: [40, 17, 22] }, side: { cm: [450, 500, 450], in: [18, 20, 18] }, least: [300, 200, 250], most: [2400, 1000, 1200], woods: ['pine', 'plywood', 'oak'] },
  bench: { make: bench, say: '(?:garden |park |outdoor |entry(?:way)? |hall(?:way)? |sitting )?bench(?:es)?', order: 'whd', usual: { cm: [1200, 450, 360], in: [48, 18, 14] }, least: [500, 250, 240], most: [2400, 600, 600], woods: ['pine', 'larch', 'oak'], outside: true },
  birdhouse: { make: birdhouse, say: 'bird ?(?:house|box|home)(?:e?s)?|nest(?:ing)? ?box(?:es)?|house for (?:the )?birds', order: 'whd', usual: { cm: [150, 250, 170], in: [6, 10, 7] }, least: [110, 190, 120], most: [350, 500, 350], woods: ['pine', 'larch', 'oak'], outside: true },
  planter: { make: planter, say: '(?:garden )?planters?(?: box(?:es)?)?|(?:flower|plant|window|herb) ?box(?:es)?|raised (?:garden )?beds?|flower ?beds?', order: 'wdh', usual: { cm: [800, 350, 350], in: [32, 14, 14] }, least: [250, 150, 180], most: [2400, 900, 1200], woods: ['larch', 'pine', 'oak'], outside: true },
  frame: { make: frame, say: '(?:picture|photo|poster|art|painting) ?frames?|frame for (?:a|my|this|the) (?:picture|photo|poster|painting|print)', order: 'wh', usual: { cm: [210, 297, 30], in: [8, 10, 1.25] }, least: [80, 80, 10], most: [1200, 1200, 60], woods: ['pine', 'oak'] },
  box: { make: box, say: '(?:storage|toy|wooden|tool|blanket|keepsake|treasure|wood) ?(?:box|chest|crate)(?:es|s)?|(?:box|chest|crate)(?:es|s)?(?: with a lid| for (?:my |the )?(?:toys|tools|blankets|storage|shoes|books))?', order: 'wdh', usual: { cm: [600, 350, 400], in: [24, 14, 16] }, least: [180, 120, 140], most: [1500, 800, 800], woods: ['pine', 'plywood', 'oak', 'mdf'] },
  stool: { make: stool, say: '(?:step|foot|kitchen|kids|toddler|bathroom) ?stools?|step ?stools?|stools?', order: 'whd', usual: { cm: [400, 440, 400], in: [16, 17, 16] }, least: [280, 150, 200], most: [700, 600, 600], woods: ['plywood', 'pine', 'oak'] },
};
const IN = 25.4;
/** The size of one of them when none is said. @returns { w, h, d } in mm */
function usual(id, kind = 'cm', said = '') {
  const k = KNOWN[id], set = /\bcoffee\b/.test(said) ? k.low : /\b(?:side|bedside|end)\b/.test(said) ? k.side : null, [w, h, d] = (set || k.usual)[kind].map((v) => (kind === 'in' ? v * IN : v));
  return id === 'wallshelf' ? { w, h: d, d: h } : { w, h, d };
}

/**
 * @param id one of KNOWN  @param o { w, h, d, wood, kind, shelves, hole }
 * @returns the plan, see Bench.finish, with `kept`: what was asked for and cannot be, in words
 */
function plan(id, o = {}) {
  const k = KNOWN[id], kind = o.kind === 'in' ? 'in' : 'cm', base = usual(id, kind, o.said), kept = [], size = { ...base };
  const lim = id === 'wallshelf' ? { w: 0, d: 1, h: 2 } : { w: 0, h: 1, d: 2 };
  for (const a of ['w', 'h', 'd']) if (o[a]) { size[a] = Math.max(k.least[lim[a]], Math.min(k.most[lim[a]], o[a])); if (Math.abs(size[a] - o[a]) > 1) kept.push({ axis: a, mm: size[a] }); }
  const wood = o.wood && k.woods.includes(o.wood) ? o.wood : k.woods[0];
  if (o.wood && wood !== o.wood) kept.push({ wood: o.wood, instead: wood });
  return Object.assign(k.make({ ...size, wood, kind, shelves: o.shelves, hole: o.hole }), { what: id, known: true, kept, order: k.order });
}

module.exports = { KNOWN, plan, usual, planks, SIZES };
