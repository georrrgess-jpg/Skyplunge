'use strict';
// Scenes of an explanation that hold more than a drawing: a small hologram that turns, a photo with its credit, and a
// formula that is put together term by term. Beside the first two stand a few words, or what is reckoned from the lines:
// a chart, a short timeline or the formula itself. Here is only where everything stands. The hologram turns in the window
// (renderer/canvas-holo.js), the photo comes from ../explain/photo.js; until then, and on paper, a drawing holds its place.
const { item, strip, keyOf, pair } = require('./parse');
const { readNumber, widthOf } = require('./text');
const { alike } = require('./units');
const { read, compile } = require('./formula');
const { setFormula, chemical, termsIn } = require('./closeup');
const { lift, sheen, rect, path, circle, text, words, wrap } = require('./page');
const { drawPic, guessPic, pictureOf } = require('./pics');
const { figure, nameOf, groundOf } = require('./figures');
const { ground, halo } = require('./plates');
const { W, H, TOP, EDGE, LOW } = require('./stage');

/** "Aorta: takes the blood away" as { of, text }, or null for a line of another kind */
const told = (l) => { const [of, text] = pair(strip(l)); return text && of.length < 60 ? { of: item(of).label, text: strip(text) } : null; };
const n1 = (v) => Number(v.toFixed(1)), at = (els, x, y, k = 1) => ({ t: 'g', x: n1(x), y: n1(y), k, els });
const ROOM = { x: EDGE, y: TOP + 6, w: W - EDGE * 2, h: H - TOP - LOW - 2 }, SIDE = 344;

// ------------------------------------------------------------ the hologram ---
/** The models Bob has. A saved page has none: there the drawing stands. */
const models = () => { try { return require('../holo/models'); } catch { return { known: () => null, MODELS: {} }; } };
/** The name of a model that Bob has, somewhere in these words: "How the heart beats" is about the heart. */
function modelIn(said) {
  const { known, MODELS } = models(), whole = known(said);
  if (whole) return whole;
  const s = ` ${keyOf(said).replace(/[^\p{L}\p{N}]+/gu, ' ')} `, names = Object.values(MODELS).flatMap((m) => m.say).sort((a, b) => b.length - a.length);
  const name = names.find((n) => s.includes(` ${n} `) || s.includes(` ${n}s `));
  return name ? known(name) : null;
}
const roundBox = (x, y, w, h, r) => `M${n1(x + r)} ${n1(y)}H${n1(x + w - r)}Q${n1(x + w)} ${n1(y)} ${n1(x + w)} ${n1(y + r)}V${n1(y + h - r)}Q${n1(x + w)} ${n1(y + h)} ${n1(x + w - r)} ${n1(y + h)}H${n1(x + r)}Q${n1(x)} ${n1(y + h)} ${n1(x)} ${n1(y + h - r)}V${n1(y + r)}Q${n1(x)} ${n1(y)} ${n1(x + r)} ${n1(y)}Z`;
/** A large figure in the middle of a frame w by h. */
const placed = (scene, name, w, h, part) => { const f = figure(scene, name), k = Math.min((w * part) / f.w, (h * part) / f.h), q = at(f.els, w / 2, h / 2, Number(k.toFixed(4)));
  // A whole landscape has edges, and they are round.
  return groundOf(name) ? { ...q, clip: roundBox(-f.w / 2, -f.h / 2, f.w, f.h, 16 / k) } : q; };
const plain = (s) => keyOf(s).replace(/^(?:the|an?|its|our) /, '').replace(/s$/, '');
/** "Oxygen: ball 0.7 at 0 0 0 red" builds a part; "Wheel: disc that turns" tells of one. */
const shapeLine = (l) => { if (!/:\s*[a-z]+\s+-?[\d.]/i.test(l)) return null; try { const p = require('../holo/parse').readPart(l); return typeof p === 'string' ? null : p; } catch { return null; } };

/** "Aorta: takes the blood away" belongs to a part of the model; what belongs to none stands beside it. */
function partOf(model, name) {
  const want = plain(name), named = model.parts.filter((p) => !p.quiet);
  return named.find((p) => plain(p.name) === want) || named.find((p) => ` ${plain(p.name)} `.includes(` ${want} `) || ` ${want} `.includes(` ${plain(p.name)} `)) || null;
}

/** One that was written for this scene, part by part. */
function ownModel(title, lines) {
  const { parts } = require('../holo/parse').build(title, lines);
  return { id: keyOf(title), title, parts };
}

function holo(scene, lines, { named = '', topic = '', photos, still } = {}) {
  const t = scene.theme, made = lines.filter(shapeLine), own = made.length > 1;
  const rest = own ? lines.filter((l) => !made.includes(l)) : [...lines], first = rest[0] && !/[:=]|->/.test(rest[0]) ? strip(rest.shift()) : '';
  const model = own ? ownModel(named || topic, made) : (first && modelIn(first)) || modelIn(named) || modelIn(topic);
  if (!model) return photo(scene, lines, { named, topic, photos, still }); // what there is no model of is seen as well as it can be
  // What is inside is only seen when it is open.
  const cut = !!model.open || (model.cut || model.open !== undefined ? /\b(?:inside|cross.?section|cut|layers?|core)\b/i.test(`${first} ${named}`) : false), said = [], other = [];
  for (const l of rest) { const p = told(l), of = p && partOf(model, p.of); of ? said.push({ part: of.name, id: of.id, text: p.text }) : other.push(l); }
  // Who names none still sees what they are looking at.
  const labels = (said.length ? said.slice(0, 5) : other.length ? [] : model.parts.filter((p) => !p.quiet && p.note).slice(0, 4).map((p) => ({ part: p.name, id: p.id, text: p.note })))
    .map((q) => ({ ...q, high: highOf(model.parts.find((p) => p.id === q.id)) })).sort((a, b) => b.high - a.high); // from the top down, as they are in it, so that no line crosses another
  const aside = labels.length || other.length, w = aside ? ROOM.w - SIDE - 26 : ROOM.w, box = { x: ROOM.x, y: ROOM.y, w, h: ROOM.h };
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, r = Math.min(box.w, box.h) / 2;
  // What shines in the dark needs a night around it, on bright paper.
  const night = !t.dark && (model.sunlight || model.parts.some((p) => p.glow || p.orbit));
  scene.item('back:hall', { x: cx, y: cy }, [halo(scene, 0, 0, r * 1.25, t.dark ? t.mix(t.colour(0), '#ffffff', 0.25) : t.mix(t.colour(0), '#ffffff', 0.6), t.dark ? 0.26 : 0.4)]);
  // The drawing in its place is what is seen on paper, and by a PC that cannot show models.
  const name = nameOf(model.title) || nameOf(first || named), drawn = name && placed(scene, name, box.w, box.h, 0.82), pic = guessPic(model.title, t.world) || guessPic(first || named, t.world) || pictureOf(model.title, null, t.world);
  const inPlace = drawn ? [drawn] : [ground(scene, box.w / 2, box.h * 0.84, r * 0.6), drawPic(scene, pic, box.w / 2, box.h / 2, r * 1.3, { hue: t.colour(0), name: model.title })];
  const X = ROOM.x + ROOM.w - SIDE, hang = (names = []) => scene.item('holo', { x: box.x, y: box.y, enter: 'fade' }, [...(night ? nightSky(scene, box) : []), { ...at(inPlace, 0, 0), holo: { w: box.w, h: box.h, model, paper: night ? '#141a33' : t.paper, ...(cut && { cut }), names } }]);
  if (!labels.length) hang();
  if (!aside) return true;
  if (!labels.length) return beside(scene, other, { x: X, y: ROOM.y, w: SIDE, h: ROOM.h }, cx, cy);
  const rows = labels.map((q) => ({ ...q, name: wrap(q.part, { max: SIDE - 24, size: 19, weight: 720, lines: 2 }), say: wrap(q.text, { max: SIDE - 24, size: 15, weight: 520, lines: labels.length > 4 ? 2 : 3 }) }));
  const tall = (q) => q.name.h + q.say.h + 4, all = rows.reduce((s, q) => s + tall(q), 0), gap = Math.min(30, Math.max(10, (ROOM.h - all) / (rows.length + 0.6)));
  const y0 = ROOM.y + (ROOM.h - all - gap * (rows.length - 1)) / 2, middle = rows.map((q, i) => y0 + rows.slice(0, i).reduce((s, x) => s + tall(x) + gap, 0) + q.name.h / 2);
  hang(rows.map((q, i) => ({ id: q.id, item: `n:${keyOf(q.part)}`, to: [n1(X - box.x - 8), n1(middle[i] - box.y)], colour: t.colour(i) })));
  let y = y0;
  rows.forEach((q, i) => {
    const c = t.colour(i);
    scene.item(`n:${keyOf(q.part)}`, { x: X, y, enter: 'fade' }, [rect(0, 2, 4, tall(q) - 4, 2, { fill: c }), ...words(q.name, 18, q.name.h / 2, { a: 'start', fill: t.ink }), ...words(q.say, 18, q.name.h + 4 + q.say.h / 2, { a: 'start', fill: t.soft })]);
    y += tall(q) + gap;
  });
  scene.pace = rows.map((q) => [`n:${keyOf(q.part)}`]);
  return true;
}
/** How high a part is in its model, about. */
const highOf = (p) => (p?.at?.[1] || 0) + (p?.points ? p.points.reduce((s, q) => s + (q[1] || 0), 0) / p.points.length : 0);
/** A window into the night, with a few stars that always stand where they stood. */
function nightSky(scene, { w, h }) {
  const stars = Array.from({ length: 26 }, (_, i) => circle(n1(((i * 137.5) % (w - 40)) + 20), n1(((i * 83.7 + (i % 5) * 41) % (h - 40)) + 20), [0.8, 1.2, 0.9, 1.6][i % 4], { fill: '#ffffff', o: [0.3, 0.55, 0.4, 0.7][i % 4] }));
  return [...lift(scene.theme, 0, 0, w, h, 22, 1.4), rect(0, 0, w, h, 22, { fill: scene.gradient('night', ['#1d2547', '#0c1024'], { x2: 0, y2: 1 }) }), ...stars];
}

// --------------------------------------------------------------- the photo ---
/** What the photo is of, and the lines beside it. */
function shownIn(lines, title) {
  const first = lines[0] && !/[:=]|->/.test(lines[0]) ? strip(lines[0]) : '';
  return [first || title, first ? lines.slice(1) : [...lines]];
}
const hasModel = (s, title) => { const [of] = shownIn(s.lines, s.title || title); return !!(modelIn(of) || modelIn(s.title) || modelIn(title)) || s.lines.filter(shapeLine).length > 1; };
/** The photos that an explanation will need. @returns names */
const photosIn = (story) => story.scenes.filter((s) => s.kind === 'photo' || (s.kind === 'holo' && !hasModel(s, story.title))).map((s) => shownIn(s.lines, s.title || story.title)[0]);

function photo(scene, lines, { named = '', topic = '', photos, still } = {}) {
  const t = scene.theme, [of, rest] = shownIn(lines, named || topic), got = photos?.get?.(of) || null;
  const aside = rest.length > 0, most = { w: aside ? ROOM.w - SIDE - 30 : ROOM.w, h: ROOM.h - 22 }, shape = got ? got.w / got.h : 4 / 3;
  // It fills its frame: of a very wide or high one the middle is shown.
  const ratio = Math.max(0.8, Math.min(aside ? 1.5 : 1.9, shape)), w = Math.min(most.w, most.h * ratio), h = w / ratio, x = aside ? ROOM.x + (most.w - w) / 2 : (W - w) / 2, y = ROOM.y + (most.h - h) / 2;
  const k = got ? Math.max(w / got.w, h / got.h) : 1, iw = got ? got.w * k : w, ih = got ? got.h * k : h;
  const frame = roundBox(0, 0, w, h, 18);
  if (!got) {
    // Until it is there, and where there is none, a drawing stands free in its place.
    const name = nameOf(of), pic = guessPic(of, t.world) || pictureOf(of, null, t.world);
    scene.item('back:hall', { x: x + w / 2, y: y + h / 2 }, [halo(scene, 0, 0, h * 0.62, t.dark ? t.mix(t.colour(0), '#ffffff', 0.25) : t.mix(t.colour(0), '#ffffff', 0.6), t.dark ? 0.26 : 0.4)]);
    scene.item('photo:still', { x, y, enter: 'fade' }, name ? [placed(scene, name, w, h, 0.94)] : [ground(scene, w / 2, h * 0.86, h * 0.3), drawPic(scene, pic, w / 2, h / 2, Math.min(w, h) * 0.78, { hue: t.colour(0), name: of })]);
  } else {
    const image = { t: 'image', x: n1((w - iw) / 2), y: n1((h - ih) / 2), w: n1(iw), h: n1(ih), href: got.image };
    scene.item('photo:here', { x, y, enter: 'fade' }, [...lift(t, 0, 0, w, h, 18, 1.6), { ...at([still ? image : { ...at([image], 0, 0), move: { how: 'near', at: [n1(w / 2), n1(h / 2)], ms: 13000 } }], 0, 0), clip: frame }, path(frame, { stroke: t.dark ? '#ffffff' : t.ink, sw: 1, o: 0.14 })]);
  }
  // Whose it is stands with it, always.
  if (got) { const c = wrap(got.credit, { max: w - 8, size: 12, weight: 500, lines: 1 }); scene.item('about:credit', { x: x + 4, y: y + h + 14, enter: 'fade' }, words(c, 0, 0, { a: 'start', fill: t.soft })); }
  if (aside) beside(scene, rest, { x: ROOM.x + ROOM.w - SIDE, y: ROOM.y, w: SIDE, h: ROOM.h }, x + w, y + h / 2);
  scene.wants = got ? null : keyOf(of); // see parts/explain.js
  return true;
}

// ------------------------------------------------------ what stands beside ---
const YEAR = /^(?:(?:\d{1,2} )?(?:[A-Z][a-z]{2,8} )?\d{3,4}|\d{1,5} ?(?:BC|AD|BCE|CE)|(?:about|around) \d{3,4})$/;
/** "1000 * 1.05^10 dollars" is worked out here, so the bar is as long as it has to be and nobody had to do sums in his head. */
function reckon(row) {
  const m = /^=?\s*((?=[^a-z]*(?:[*^]| [/+] ))[\d.,()\s+*/^-]*[\d)])\s*([^\d\s=][^\d=]*)?$/i.exec(row.text);
  if (!m) return readNumber(row.text);
  try {
    const v = compile(m[1].replace(/,(?=\d{3}\b)/g, ''), []).run({});
    if (!Number.isFinite(v)) return null;
    row.how = m[1].replace(/\s*\*\s*/g, ' × ').replace(/\^(\d+)/g, (_, n) => [...n].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('')).trim();
    return readNumber(`${Number(v.toPrecision(v >= 1000 ? Math.ceil(Math.log10(v)) : 3))}${m[2] ? ` ${m[2]}` : ''}`);
  } catch { return null; }
}

/** Lines as they come: dates make a short timeline, amounts of one kind a chart, an equation is set as one, the rest are words. */
function beside(scene, lines, box) {
  const rows = lines.map(told).filter(Boolean), eq = lines.some((l) => /=/.test(l) && !/^[^=]{1,40}:\s/.test(l));
  if (eq) return setTerms(scene, lines, { ...box, y: box.y + 10, h: box.h - 20 }, { most: 40, below: true });
  if (rows.length < lines.length || !rows.length) return list(scene, lines, box);
  if (rows.length > 1 && rows.some((r) => YEAR.test(r.of)) && rows.every((r) => YEAR.test(r.of) || /^\d{1,3}$/.test(r.of))) return dates(scene, rows.slice(0, 6), box);
  const nums = rows.map((r) => reckon(r));
  if (rows.length > 1 && nums.every((q) => q && q.value >= 0 && !q.rest)) {
    alike(nums);
    const units = new Set(nums.map((q) => `${q.before}${q.after}`.trim().toLowerCase())), size = nums.map((q) => q.value).filter(Boolean);
    // Bare numbers a hundred times apart count different things: they are no bars of one chart.
    if (units.size === 1 && ([...units][0] || rows.length > 3 || Math.max(...size) < 60 * Math.min(...size))) return chart(scene, rows.slice(0, 6), nums, box);
  }
  if (rows.length < 4 && nums.every((q) => q && !q.rest)) return figures(scene, rows, nums, box);
  return list(scene, lines, box);
}

const show = (q) => (q.tell ? q.tell(q.value) : `${q.before || ''}${Number(q.value).toLocaleString('en-US', { maximumFractionDigits: Math.max(q.digits || 0, 0) })}`);
const unit = (q) => (q.tell || !q.after ? '' : `${/^[%°]/.test(q.after.trim()) ? '' : '\u00a0'}${q.after.trim()}`);
/** One to three numbers that have nothing in common but the picture: each large, with what it counts. */
function figures(scene, rows, nums, { x, y, w, h }) {
  const t = scene.theme, step = Math.min(128, h / rows.length), top = y + (h - step * rows.length) / 2;
  rows.forEach((r, i) => {
    const big = `${show(nums[i])}${unit(nums[i])}`, m = wrap(big, { max: w, size: 44, weight: 760, lines: 1 }), size = /…$/.test(m.lines.at(-1)) ? 30 : 44;
    scene.item(`n:${keyOf(r.of)}`, { x, y: top + step * i + step / 2, enter: 'up' }, [...words(wrap(big, { max: w, size, weight: 760, lines: 1 }), 0, -12, { a: 'start', fill: t.word(i) }), ...words(wrap(item(r.of).label, { max: w, size: 17, weight: 600, lines: 1 }), 0, 24, { a: 'start', fill: t.soft })]);
  });
  scene.pace = rows.map((r) => [`n:${keyOf(r.of)}`]);
  return true;
}

/** Bars as long as the amounts are, each with its number at the end. */
function chart(scene, rows, nums, { x, y, w, h }) {
  const t = scene.theme, most = Math.max(...nums.slice(0, rows.length).map((q) => q.value)) || 1, step = Math.min(74, h / rows.length), top = y + (h - step * rows.length) / 2;
  const full = (q) => `${show(q)}${unit(q)}`;
  const room = Math.max(...rows.map((_, i) => widthOf(full(nums[i]), 17, 720))) + 12;
  rows.forEach((r, i) => {
    const long = Math.max(5, ((w - room) * nums[i].value) / most), cy = top + step * i, name = wrap(item(r.of).label, { max: w, size: 15.5, weight: 640, lines: 1 });
    const how = r.how && widthOf(name.lines[0], 15.5, 640) + widthOf(r.how, 13, 540) + 14 < w ? [text(r.how, widthOf(name.lines[0], 15.5, 640) + 12, 14.5, 13, { a: 'start', b: 540, fill: t.soft })] : [];
    scene.item(`n:${keyOf(r.of)}`, { x, y: cy, enter: 'fade' }, [...words(name, 0, 14, { a: 'start', fill: t.ink }), ...how]);
    scene.item(`b:${i}`, { x, y: cy + 27, enter: 'right' }, [rect(0, 0, w - room, 18, 9, { fill: t.mix(t.paper, t.ink, 0.07) }), rect(0, 0, long, 18, 9, { fill: sheen(scene, i % 8) })]);
    scene.item(`v:${i}`, { x: x + long + 10, y: cy + 36, enter: 'fade' }, [text(full(nums[i]), 0, 0, 17, { a: 'start', b: 720, fill: t.ink })]);
  });
  scene.pace = rows.map((r, i) => [`n:${keyOf(r.of)}`, `b:${i}`, `v:${i}`]);
  return true;
}

/**
 * A few amounts on the whole stage: a picture, its bar and the number, each large enough to be read from the sofa. The
 * longest one has the colour, as that is what is looked at first.
 * @returns false for what a real chart with an axis shows better
 */
function bar(scene, lines) {
  const t = scene.theme, rows = lines.map(told), nums = rows.map((r) => r && reckon(r)), n = rows.length;
  if (n < 2 || n > 6 || !nums.every((q) => q && q.value >= 0 && !q.rest) || rows.some((r) => YEAR.test(r.of))) return false;
  alike(nums);
  if (new Set(nums.map((q) => `${q.before}${q.after}`.trim().toLowerCase())).size > 1) return false;
  const all = lines.map((l) => item(pair(strip(l))[0])), pics = all.map((e) => (e.icon ? pictureOf(e.label, e.icon, t.world) : guessPic(e.label, t.world))), seen = pics.every(Boolean), full = (q) => `${show(q)}${unit(q)}`;
  const step = Math.min(118, ROOM.h / n), size = seen ? Math.min(84, step * 0.8) : 0, x = ROOM.x + (seen ? size + 26 : 10), z = n > 4 ? 22 : 28, room = Math.max(...nums.map((q) => widthOf(full(q), z, 760))) + 18, w = ROOM.x + ROOM.w - 10 - x - room, thick = n > 4 ? 22 : 30;
  const most = Math.max(...nums.map((q) => q.value)) || 1, top = ROOM.y + (ROOM.h - step * n) / 2, fair = t.mix(t.colour(0), t.paper, t.dark ? 0.5 : 0.52);
  rows.forEach((r, i) => {
    const long = Math.max(8, (w * nums[i].value) / most), cy = top + step * (i + 0.5), first = nums[i].value === most, name = wrap(all[i].label, { max: w, size: n > 4 ? 17 : 19, weight: 680, lines: 1 }), at0 = cy - (thick + 24) / 2;
    if (seen) scene.item(`d:${i}`, { x: ROOM.x + size / 2, y: cy, enter: 'pop' }, [drawPic(scene, pics[i], 0, 0, size, { hue: t.colour(0), name: all[i].label })]);
    scene.item(`n:${keyOf(r.of)}`, { x, y: at0 + 9, enter: 'fade' }, [...words(name, 0, 0, { a: 'start', fill: t.ink }), ...(r.how ? [text(r.how, widthOf(name.lines[0], n > 4 ? 17 : 19, 680) + 14, 1, 14, { a: 'start', b: 540, fill: t.soft })] : [])]);
    scene.item(`b:${i}`, { x, y: at0 + 24, enter: 'right' }, [rect(0, 0, w, thick, thick / 2, { fill: t.mix(t.paper, t.ink, 0.06) }), rect(0, 0, long, thick, thick / 2, { fill: first ? sheen(scene, 0) : fair })]);
    scene.item(`v:${i}`, { x: x + long + 14, y: at0 + 24 + thick / 2, enter: 'fade' }, [text(full(nums[i]), 0, 0, z, { a: 'start', b: 760, fill: first ? t.word(0) : t.ink })]);
  });
  scene.pace = rows.map((r, i) => [...(seen ? [`d:${i}`] : []), `n:${keyOf(r.of)}`, `b:${i}`, `v:${i}`]);
  return true;
}

/** A short string of dates, from the top down. */
function dates(scene, rows, { x, y, w, h }) {
  const t = scene.theme, set = rows.map((r) => ({ r, m: wrap(r.text, { max: w - 40, size: 15.5, weight: 560, lines: 2 }) })), tall = (q) => 24 + q.m.h, all = set.reduce((s, q) => s + tall(q), 0), gap = Math.min(30, (h - all) / Math.max(1, rows.length - 1 + 0.5));
  let cy = y + Math.max(0, (h - all - gap * (rows.length - 1)) / 2);
  const top = cy + 11, foot = cy + all + gap * (rows.length - 1) - tall(set.at(-1)) + 11;
  scene.item('axis', { enter: 'draw' }, [path(`M${x + 8} ${n1(top)}V${n1(foot)}`, { stroke: t.mix(t.paper, t.ink, 0.22), sw: 2.4 })]);
  set.forEach(({ r, m }, i) => {
    scene.item(`n:${keyOf(r.of)}`, { x, y: cy, enter: 'pop' }, [circle(8, 11, 8, { fill: t.paper }), circle(8, 11, 6, { fill: t.colour(i) }), text(r.of, 30, 11, 19, { a: 'start', b: 740, fill: t.ink }), ...words(m, 30, 24 + m.h / 2, { a: 'start', fill: t.soft })]);
    cy += tall({ m }) + gap;
  });
  scene.pace = rows.map((r) => [`n:${keyOf(r.of)}`]);
  return true;
}

/** A few words, each with what there is to know. */
function list(scene, lines, { x, y, w, h }) {
  const t = scene.theme, rows = lines.slice(0, 5).map((l) => { const p = told(l), of = item(p ? p.of : l); return { name: wrap(of.label, { max: w - 20, size: 19, weight: 720, lines: 2 }), say: p ? wrap(p.text, { max: w - 20, size: 15.5, weight: 540, lines: 3 }) : of.sub ? wrap(of.sub, { max: w - 20, size: 15.5, weight: 540, lines: 3 }) : null, key: keyOf(of.label) }; });
  const tall = (q) => q.name.h + (q.say ? q.say.h + 4 : 0), all = rows.reduce((s, q) => s + tall(q), 0), gap = Math.min(28, Math.max(10, (h - all) / (rows.length + 0.6)));
  let cy = y + Math.max(0, (h - all - gap * (rows.length - 1)) / 2);
  rows.forEach((q, i) => {
    scene.item(`n:${q.key}`, { x, y: cy, enter: 'fade' }, [rect(0, 2, 4, tall(q) - 4, 2, { fill: t.colour(i) }), ...words(q.name, 18, q.name.h / 2, { a: 'start', fill: t.ink }), ...(q.say ? words(q.say, 18, q.name.h + 4 + q.say.h / 2, { a: 'start', fill: t.soft }) : [])]);
    cy += tall(q) + gap;
  });
  return true;
}

// ------------------------------------------------------------- the formula ---
/**
 * A formula as in a book, large, put together term by term: an empty place for each, and as a term is spoken of it comes in
 * its colour, with what it means below it.
 * @param below the meanings stand under each other, as beside a picture
 */
function setTerms(scene, lines, box, { most = 84, below = false, title = '' } = {}) {
  const t = scene.theme, problems = [], { sums, names, apart } = termsIn(lines, { title }, problems), one = sums.slice(0, below ? 1 : 2);
  const hue = new Map(names.map((n, i) => [n.name, n.color ?? i % 8])), els = new Map(), signs = [], high = names.length ? (below ? 0.36 : 0.46) : 1;
  const word = (name, made) => { if (!els.has(name)) els.set(name, []); els.get(name).push(...made.map((e) => ({ ...e, fill: hue.has(name) ? t.word(hue.get(name)) : t.ink }))); };
  const sign = (e) => signs.push(e.t === 'text' ? { ...e, fill: t.ink } : { ...e, stroke: t.ink });
  const set = one.map((s) => {
    try {
      const tree = read(apart(s), names.map((n) => n.name), { free: true }), full = setFormula(tree, most, word, sign), k = Math.min(1, (box.w - 40) / full.w, (box.h * high - 30) / one.length / (full.up + full.down));
      return k < 1 ? setFormula(tree, Math.max(22, most * k), word, sign) : full;
    } catch {
      const m = wrap(chemical(s), { max: box.w - 20, size: Math.min(most, 44), weight: 660, lines: 2 });
      return { w: m.w, up: m.h / 2, down: m.h / 2, put: (x, y) => signs.push(...words(m, x + m.w / 2, y, { fill: t.ink })) };
    }
  });
  const tall = set.reduce((s, b) => s + b.up + b.down + 22, -22), zone = names.length ? box.h * high : box.h;
  let y = box.y + (zone - tall) / 2;
  for (const b of set) { b.put(box.x + (box.w - b.w) / 2, y + b.up); y += b.up + b.down + 22; }
  const bounds = (list) => list.reduce(([a, b, c, d], e) => { const w = widthOf(e.v, e.s, e.b), x = e.a === 'middle' ? e.x - w / 2 : e.x; return [Math.min(a, x), Math.min(b, e.y - e.s * 0.8), Math.max(c, x + w), Math.max(d, e.y + e.s * 0.16)]; }, [Infinity, Infinity, -Infinity, -Infinity]);
  const told = names.filter((n) => els.has(n.name)).slice(0, below ? 5 : 6);
  const seats = told.flatMap((n) => els.get(n.name).filter((e) => e.t === 'text' && e.s > 12).map((e) => { const [a, b, c, d] = bounds([e]); return rect(a - 6, b - 4, c - a + 12, d - b + 10, 10, { fill: t.tint(hue.get(n.name)), o: t.dark ? 0.7 : 0.8 }); }));
  if (signs.length) scene.item('signs', { enter: 'fade' }, signs);
  if (seats.length) scene.item('sheet:seats', { enter: 'fade' }, seats);
  for (const [name, list] of els) scene.item(`n:${keyOf(name)}`, { enter: 'fade', tip: names.find((n) => n.name === name)?.said || '' }, list);
  if (!told.length) return true;
  const cols = below ? 1 : told.length > 4 ? 3 : told.length, wide = (box.w - 18 * (cols - 1)) / cols, w = below ? box.w : Math.min(280, wide), left = below ? box.x : box.x + (box.w - w * cols - 18 * (cols - 1)) / 2;
  // In the order in which the letters stand, so that no line crosses another.
  const order = below ? told : [...told].sort((a, b) => bounds(els.get(a.name).slice(0, 1))[0] - bounds(els.get(b.name).slice(0, 1))[0]);
  // A line may not run through another term, as from the top of a fraction: then the colours alone say what belongs together.
  const all = order.map((n) => bounds(els.get(n.name).slice(0, 1))), open = !below && order.length <= cols && all.every(([a, , c, d]) => all.every(([a2, b2, c2]) => b2 < d - 4 || c2 < a - 14 || a2 > c + 14));
  const cards = order.map((n) => ({ n, c: hue.get(n.name), head: n.label.replace(/_/g, ' '), m: wrap(n.said, { max: below ? w - 64 : w - 34, size: below ? 15.5 : 17, weight: 560, lines: 3 }) }));
  const high2 = below ? 0 : Math.max(...cards.map((q) => q.m.h)) + 58, lines2 = Math.ceil(cards.length / cols), start = box.y + zone + (below ? 14 : 26), free = box.y + box.h - start;
  let cy = start + (below ? 0 : Math.max(0, (free - lines2 * high2 - (lines2 - 1) * 16) / 2.6));
  cards.forEach((q, i) => {
    const inRow = Math.min(cols, cards.length - Math.floor(i / cols) * cols), key = keyOf(q.n.name), col = i % cols, x = left + col * (w + 18) + (below ? 0 : ((cols - inRow) * (w + 18)) / 2), row = Math.floor(i / cols), top = below ? cy : cy + row * (high2 + 16);
    if (below) {
      const h = Math.max(34, q.m.h + 8);
      scene.item(`p:${key}`, { x, y: top, enter: 'pop' }, [rect(0, h / 2 - 16, 46, 32, 10, { fill: t.tint(q.c) }), text(q.head, 23, h / 2, q.head.length > 3 ? 13 : 18, { b: 720, fill: t.word(q.c) }), ...words(q.m, 60, h / 2, { a: 'start', fill: t.ink })]);
      cy += h + Math.min(14, Math.max(4, (free - cards.length * 40) / cards.length));
      return;
    }
    const [a, , c, d] = bounds(els.get(q.n.name).slice(0, 1)), sx = (a + c) / 2, ex = x + w / 2;
    if (open) scene.item(`e:${key}`, { enter: 'draw' }, [path(`M${n1(sx)} ${n1(d + 10)}C${n1(sx)} ${n1((d + top) / 2 + 8)} ${n1(ex)} ${n1((d + top) / 2 - 8)} ${n1(ex)} ${n1(top)}`, { stroke: t.colour(q.c), sw: 2.4, o: 0.75 })]);
    scene.item(`p:${key}`, { x, y: top, enter: 'pop' }, [...lift(t, 0, 0, w, high2, 18), rect(0, 0, w, high2, 18, { fill: t.raised, ...(t.dark && { stroke: t.mix(t.raised, '#ffffff', 0.08), sw: 1 }) }), rect(w / 2 - 22, 0, 44, 4, 2, { fill: t.colour(q.c) }), text(q.head, w / 2, 27, 24, { b: 740, fill: t.word(q.c) }), ...words(q.m, w / 2, 48 + q.m.h / 2, { fill: t.ink })]);
  });
  // "The mass of the body" is spoken of as the mass, never as m.
  scene.names = told.map((n) => ({ name: nounOf(n.said), ids: idsOf(n) })).filter((n) => n.name);
  scene.pace = told.map(idsOf);
  return true;
}
const idsOf = (n) => ['n', 'e', 'p'].map((k) => `${k}:${keyOf(n.name)}`);
const nounOf = (said) => (/^(?:(?:the|an?|its?|your|how|of)\s+)*((?:tiny |total |own |starting |final )?[\p{L}-]{3,})/iu.exec(said)?.[1] || '');
/** @returns false for one that cannot be set so: it goes on a sheet as elsewhere */
const formula = (scene, lines, { named = '' } = {}) => {
  if (lines.filter((l) => /[=≈<>→]|->/.test(l) && !told(l)).length > 2) return false;
  return setTerms(scene, lines, { x: ROOM.x + 10, y: ROOM.y, w: ROOM.w - 20, h: ROOM.h }, { title: named });
};

module.exports = { MEDIA: { holo, photo }, bar, formula, modelIn, photosIn };
