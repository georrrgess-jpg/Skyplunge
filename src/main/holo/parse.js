'use strict';
// A model in space from a few lines of words:
//
//   | Sun: ball 3 yellow glow - Our star
//   | Earth: ball 0.7 at 8 0 0 blue orbits Sun 20s - Home
//   | Blade: box 0.3 4 0.1 at 0 2 0 white x3 around z
//
// x goes to the right, y up, z towards the viewer. The size is free: the page fits it in.

// name: [how many measures it can take, the measures when none are given]
const SHAPES = {
  ball: [3, [1]], shell: [2, [1, 0.8]], box: [3, [1, 1, 1]], tube: [2, [0.3, 2]], pipe: [3, [0.5, 2, 0.4]], cone: [3, [1, 2]], ring: [2, [1, 0.15]], disc: [2, [1, 0.08]],
  dome: [2, [1, 0]], capsule: [2, [0.4, 2]], helix: [4, [1, 4, 4, 0.1]], gear: [3, [1, 0.3, 14]], wedge: [3, [1, 1, 1]], pyramid: [2, [1, 1]], star: [2, [1, 0.3]], arrow: [2, [2, 0.1]],
  dots: [2, [2, 300]], path: [0, []], limb: [0, []], strip: [0, []], turned: [0, []], blob: [0, []], slab: [0, []],
};
const ALSO = {
  sphere: 'ball', orb: 'ball', planet: 'ball', cube: 'box', block: 'box', plate: 'box', beam: 'box', cylinder: 'tube', rod: 'tube', pole: 'tube', pillar: 'tube', hollow: 'pipe', torus: 'ring', wheel: 'ring', tyre: 'ring', tire: 'ring',
  disk: 'disc', plane: 'disc', hemisphere: 'dome', pill: 'capsule', spring: 'helix', coil: 'helix', spiral: 'helix', cog: 'gear', cogwheel: 'gear', roof: 'wedge', prism: 'wedge', cloud: 'dots', particles: 'dots', wire: 'path', cable: 'path', line: 'path', bone: 'limb', branch: 'limb', tail: 'limb', arm: 'limb', leg: 'limb', road: 'strip', belt: 'strip', ribbon: 'strip', band: 'strip', sweep: 'strip', lathe: 'turned', vase: 'turned', blobs: 'blob', body: 'blob', shape: 'slab', extrude: 'slab', outline: 'slab',
};
const COLOURS = {
  red: '#e5484d', crimson: '#b4232f', orange: '#f5803e', amber: '#ffb224', yellow: '#ffd23f', gold: '#e2b13c', lime: '#a6d854', green: '#3fae6a', mint: '#7fe0b5', teal: '#1fa8a0', cyan: '#4fd1e8', sky: '#74c0fc', blue: '#3e7bfa', navy: '#22408f',
  purple: '#8e5bf0', violet: '#8e5bf0', magenta: '#d946b8', pink: '#f582ae', brown: '#8a5a3b', tan: '#cfa97a', beige: '#e3d3b4', sand: '#dcc28c', white: '#f4f5f7', cream: '#f3ead7', silver: '#c9ced6', grey: '#8d939e', gray: '#8d939e', steel: '#9aa5b1', black: '#23262d', dark: '#3a3f4a',
  copper: '#c8743c', bronze: '#a9743b', wood: '#a8713f', brick: '#b5553c', stone: '#9d978c', skin: '#e8b796', lava: '#ff5a1f', ice: '#bfe6ff', grass: '#5fae4b', leaf: '#4c9f4a', water: '#3d9be0',
  bone: '#ece2cc', flesh: '#c8605a', leather: '#7a4a2c', rubber: '#1c1e22', plastic: '#e6e8ec', concrete: '#a5a39d', plaster: '#ece8df', cloth: '#7b8aa6', fabric: '#7b8aa6', brass: '#dfc07c', chrome: '#d9dee6', iron: '#5c626b', aluminium: '#c3c9d1', aluminum: '#c3c9d1',
  spruce: '#e6c592', pine: '#dcb682', birch: '#e2c79d', oak: '#c1955c', maple: '#dcbb8c', ash: '#d5bb93', beech: '#cf9f72', cherry: '#a8623c', mahogany: '#86432a', walnut: '#6d4a32', cedar: '#b3744a', plywood: '#d9b888', mdf: '#b79a78',
};
const FINISH = new Set(['metal', 'glass', 'glow', 'matt', 'rough', 'shiny', 'wood', 'bone', 'flesh', 'cloth']);
const FINISH_ALSO = { wooden: 'wood', leathery: 'cloth', matte: 'matt', glowing: 'glow', glossy: 'shiny', polished: 'shiny', metallic: 'metal', transparent: 'glass', clear: 'glass', see: 'glass' };
// Said of a material, these bring their finish along.
const BRINGS = { gold: 'metal', silver: 'metal', steel: 'metal', copper: 'metal', bronze: 'metal', lava: 'glow', ice: 'glass', water: 'glass', stone: 'rough', brick: 'rough', wood: 'wood', bone: 'bone', flesh: 'flesh', leather: 'cloth', cloth: 'cloth', fabric: 'cloth', rubber: 'rough', concrete: 'rough', plaster: 'rough', plastic: 'shiny', brass: 'metal', chrome: 'metal', iron: 'metal', aluminium: 'metal', aluminum: 'metal',
  spruce: 'wood', pine: 'wood', birch: 'wood', oak: 'wood', maple: 'wood', ash: 'wood', beech: 'wood', cherry: 'wood', mahogany: 'wood', walnut: 'wood', cedar: 'wood', plywood: 'wood', mdf: 'matt' };
const SKINS = new Set(['sun', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'venus', 'mercury', 'uranus', 'neptune', 'rock', 'marble', 'lavaflow', 'stripes', 'windows']);

const MOST = 160, MOST_COPIES = 72;
const num = (s) => Number(String(s).replace(/^[+]/, ''));
const isNum = (s) => /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(s);
const keyOf = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** "0.3 4 0.1 at 0 2 0 white" from here on as numbers, however they are set apart */
function numbers(words, i, most) {
  const out = [];
  while (i < words.length && out.length < most && isNum(words[i])) out.push(num(words[i++]));
  return [out, i];
}

/** These end a name of several words, as in "in front wheel hollow 0.1". */
const ENDS = /^(?:at|spins?|turn(?:ed)?|tilt(?:ed)?|x\d+|every|hollow|open|bevel|round|thick|holes?|cut|mirror(?:ed)?|arc|top|smooth)$/;
/** One line. @returns a part, or a string saying what is wrong with it */
function readPart(line) {
  const m = /^(.*?)\s*:\s*(\S.*)$/.exec(line.trim());
  if (!m) return `"${line.slice(0, 40)}" needs a name, a colon and a shape`;
  // The note comes after a dash with spaces around it, which no measure has.
  const cut = m[2].search(/\s[-–—]\s+(?=[^\d\s.]|\d[\d.,]*\s+[a-z]{3})/i), spec = (cut < 0 ? m[2] : m[2].slice(0, cut)).trim(), note = cut < 0 ? '' : m[2].slice(cut).replace(/^\s[-–—]\s+/, '').trim().slice(0, 220);
  let name = m[1].replace(/^["“*]+|["”*]+$/g, '').trim().slice(0, 48);
  const quiet = /^\(.*\)$|^[._]/.test(name);
  if (quiet) name = name.replace(/^\(|\)$|^[._]+/g, '');
  const words = spec.toLowerCase().replace(/(\d)\s*[×*]\s*(?=\d)/g, '$1 ').replace(/[,;]/g, (c) => (c === ',' ? ' , ' : ' ')).split(/\s+/).filter(Boolean);
  const shape = SHAPES[words[0]] ? words[0] : ALSO[words[0]];
  if (!shape) return `"${words[0]}" is no shape; there are ${Object.keys(SHAPES).join(', ')}`;
  const p = { name, shape, size: [], at: [0, 0, 0], turn: [0, 0, 0], note };
  if (quiet) p.quiet = true;
  let i = 1;
  if (!SHAPES[shape][0]) {
    // A row of points, set apart by commas: "path 0.1: 0 0 0, 1 2 0" or "blob 0 0 0 1, 1 0 0 0.5"
    const points = [[]];
    for (; i < words.length && (isNum(words[i]) || words[i] === ','); i++) words[i] === ',' ? points.push([]) : points.at(-1).push(num(words[i]));
    p.points = points.filter((q) => q.length).slice(0, 200);
    const least = shape === 'blob' ? 1 : 2;
    if (shape === 'path' && p.points[0]?.length === 4) p.size = [p.points[0].shift()]; // how thick it is
    if (shape === 'strip' && p.points[0]?.length > 3) p.size = p.points[0].splice(0, p.points[0].length - 3).slice(0, 2); // how broad and how thick
    if (shape === 'strip') p.size = [p.size[0] ?? 0.5, p.size[1] ?? 0.05];
    if (shape === 'limb') p.points.forEach((q) => q.length < 4 && q.push(...[0, 0, 0, 0.1].slice(q.length))); // each with how thick it is there
    if (p.points.length < least) return `${shape} needs its points, set apart by commas`;
  } else [p.size, i] = numbers(words, i, SHAPES[shape][0]);
  const whole = SHAPES[shape][1];
  if (shape === 'ball' && p.size.length === 1) p.size = [p.size[0]];
  else p.size = whole.map((v, k) => p.size[k] ?? (k && shape === 'box' ? p.size[0] : v)).concat(p.size.slice(whole.length));
  for (; i < words.length; i++) {
    const w = words[i], next = words[i + 1];
    let got;
    if (w === ',') continue;
    if (w === 'at') ([got, i] = numbers(words.filter((x, k) => k <= i || x !== ','), i + 1, 3)), (i -= 1), (p.at = [0, 1, 2].map((k) => got[k] ?? 0));
    else if (w === 'turn' || w === 'turned' || w === 'tilt' || w === 'tilted') {
      [got, i] = numbers(words, i + 1, 3);
      i--;
      p.turn = got.length === 1 ? [0, 0, got[0]] : [0, 1, 2].map((k) => got[k] ?? 0);
    } else if (/^x\d+$/.test(w)) {
      const before = p.copies, last = i;
      p.copies = { n: clamp(num(w.slice(1)), 1, MOST_COPIES), axis: 'y' };
      if (words[i + 1] === 'around') (i++, /^[xyz]$/.test(words[i + 1] || '') && (p.copies.axis = words[++i]));
      else if (words[i + 1] === 'along' || words[i + 1] === 'step') {
        [got, i] = numbers(words, i + 2, 3);
        i--;
        p.copies = { n: p.copies.n, step: [0, 1, 2].map((k) => got[k] ?? 0) };
      }
      // Rows of rows, as the windows of a house: "x4 along 1 0 0 x3 along 0 1.2 0"
      if (before && last > 1) p.copies = p.copies.step ? { ...before, more: { ...p.copies, n: clamp(p.copies.n, 1, Math.floor(MOST_COPIES * 2 / before.n) || 1) } } : before;
    } else if (w === 'orbits' || w === 'around' || w === 'in' || w === 'on') {
      // A name may be several words; it ends at a number, or at the next word that means something.
      const from = i + 1;
      let k = from;
      while (k < words.length && !isNum(words[k]) && !/^\d+(?:\.\d+)?s$/.test(words[k]) && !COLOURS[words[k]] && !FINISH.has(words[k]) && (!ENDS.test(words[k]) || (k === from && /^(?:hollow|open|round|thick|top|smooth)$/.test(words[k])))) k++;
      const of = words.slice(from, k).join(' ');
      i = k - 1;
      if (w === 'orbits' || w === 'around') {
        p.orbit = { of, secs: 12 };
        [got, k] = numbers(words, i + 1, 1);
        if (got.length) (p.orbit.r = got[0]), (i = k - 1);
        if (words[i + 1] === 'every' || words[i + 1] === 'in') i++;
        const s = /^(\d+(?:\.\d+)?)s$/.exec(words[i + 1] || '');
        if (s) (p.orbit.secs = clamp(num(s[1]), 0.5, 600)), i++;
      } else p.in = of;
    } else if (w === 'spins' || w === 'spin' || w === 'spinning') {
      p.spin = { axis: 'y', secs: 6 };
      if (/^[xyz]$/.test(next || '')) (p.spin.axis = next), i++;
      const s = /^(-?\d+(?:\.\d+)?)s?$/.exec(words[i + 1] || '');
      if (s && num(s[1])) (p.spin.secs = Math.sign(num(s[1])) * clamp(Math.abs(num(s[1])), 0.2, 600)), i++;
    } else if (w === 'cut') {
      // It is not there itself: it is what is missing from another part.
      let k = i + 1;
      while (/^(?:out|from|of|into|the)$/.test(words[k] || '')) k++;
      const from = k;
      while (k < words.length && !isNum(words[k]) && !ENDS.test(words[k])) k++;
      p.cuts = words.slice(from, k).join(' ');
      i = k - 1;
    } else if (w === 'hollow') {
      [got, i] = numbers(words, i + 1, 1);
      i--;
      p.hollow = Math.max(0.001, got[0] ?? 0.1);
    } else if (w === 'open') p.lid = false;
    else if (w === 'bevel' || w === 'round' || w === 'thick' || w === 'arc' || w === 'top') {
      if (!isNum(next || '')) continue;
      p[w === 'round' ? 'bevel' : w] = w === 'arc' ? clamp(num(next), 5, 360) : Math.max(0, num(next));
      i++;
    } else if (w === 'smooth') p.smooth = true;
    else if (w === 'hole' || w === 'holes') {
      [got, i] = numbers(words, i + 1, 3);
      i--;
      if (got.length === 3) (p.holes ||= []).push([got[0], got[1], Math.abs(got[2])]);
    } else if (w === 'mirror' || w === 'mirrored') {
      p.pair = /^[xyz]$/.test(next || '') ? (i++, next) : 'x';
    } else if (/^#[0-9a-f]{6}$/.test(w)) p.colour = w;
    else if (/^#[0-9a-f]{3}$/.test(w)) p.colour = `#${[...w.slice(1)].map((c) => c + c).join('')}`;
    else if (COLOURS[w]) (p.colour = FINISH.has(w) && p.colour ? p.colour : COLOURS[w]), BRINGS[w] && (p.finish = FINISH.has(w) ? w : p.finish || BRINGS[w]); // "#5f6f52 wood" is painted wood
    else if (FINISH.has(w) || FINISH_ALSO[w]) p.finish = FINISH_ALSO[w] || w;
    else if (SKINS.has(w)) p.skin = w;
    // Anything else ("big", "thin", "with") says nothing that could be built.
  }
  return p;
}

/**
 * @param title  @param lines without the bar in front
 * @returns { title, parts, problems }; throws when nothing can be built
 */
function build(title, lines) {
  const parts = [], problems = [], known = new Map();
  for (const line of lines) {
    if (!line.trim()) continue;
    if (parts.length >= MOST) {
      problems.push(`only the first ${MOST} parts are shown`);
      break;
    }
    const p = readPart(line);
    if (typeof p === 'string') {
      problems.push(p);
      continue;
    }
    if ([...p.size, ...p.at, ...p.turn].some((v) => !Number.isFinite(v) || Math.abs(v) > 1e4)) continue;
    p.id = `p${parts.length}`;
    if (known.has(keyOf(p.name))) p.quiet = true; // the second "Wheel" needs no sign of its own
    else known.set(keyOf(p.name), p.id);
    if (p.cuts !== undefined) p.quiet = true;
    parts.push(p);
    if (p.pair && p.cuts === undefined) parts.push(other(p, `p${parts.length}`));
    else if (p.pair) parts.push({ ...other(p, `p${parts.length}`), cuts: p.cuts });
  }
  if (!parts.length) throw new Error(problems[0] || 'a hologram needs parts, one on each line: "| Sun: ball 3 yellow glow"');
  for (const p of parts) {
    const find = (name) => known.get(keyOf(name)) || known.get(keyOf(name).replace(/^the /, ''));
    if (p.orbit) {
      const of = find(p.orbit.of);
      if (of && of !== p.id && !circles(parts, p.id, of)) p.orbit.of = of;
      else p.orbit.of = null;
    }
    if (p.in) {
      const of = find(p.in);
      if (of && of !== p.id && !circles(parts, p.id, of)) p.in = of;
      else delete p.in;
    }
    if (p.cuts !== undefined) {
      const of = find(p.cuts) || (p.cuts ? null : parts.findLast((q, i) => i < parts.indexOf(p) && q.cuts === undefined)?.id);
      if (of && of !== p.id && parts.find((q) => q.id === of).cuts === undefined) p.cuts = of;
      else (p.cuts = null), problems.push(`"${p.name}" is cut from "${p.cuts || 'nothing'}", which is not there`);
    }
  }
  if (parts.some((p) => p.cuts === null)) parts.splice(0, parts.length, ...parts.filter((p) => p.cuts !== null)); // or it would stand there as a block
  return { title: String(title || 'Hologram').trim().slice(0, 80), parts, problems };
}

/** The other of a pair: the same, as in a mirror that stands in the middle */
function other(p, id) {
  const k = 'xyz'.indexOf(p.pair), { pair, name, note, ...rest } = structuredClone(p);
  const flip = (v) => v.map((x, i) => (i === k ? -x || 0 : x));
  return {
    ...rest, id, name, note: '', quiet: true, mirror: pair, of: p.id, at: flip(p.at), turn: p.turn.map((x, i) => (i === k ? x : -x || 0)),
    ...(p.copies?.step && { copies: { ...p.copies, step: flip(p.copies.step), ...(p.copies.more && { more: { ...p.copies.more, step: flip(p.copies.more.step) } }) } }), ...(p.spin && { spin: { ...p.spin, secs: p.spin.axis === pair ? p.spin.secs : -p.spin.secs } }),
  };
}

const NAMES_OF = new Map(Object.entries(COLOURS).map(([n, c]) => [c, n]).reverse());
const short = (v) => String(Number(v.toFixed(4)));
/** A part as the line that makes it, so that what was changed since then is known to whoever writes on. */
function lineOf(p, parts = []) {
  const of = (id) => parts.find((q) => q.id === id)?.name || '', set = (v) => v.map(short).join(' '), whole = SHAPES[p.shape][1], out = [p.shape];
  if (p.points) out.push(['path', 'strip'].includes(p.shape) ? `${set(p.size)} ${p.points.map(set).join(', ')}`.trim() : p.points.map(set).join(', '));
  else out.push(set(p.size.length > 1 && p.shape !== 'box' ? p.size.slice(0, Math.max(1, p.size.findLastIndex((v, k) => v !== whole[k]) + 1)) : p.size));
  if (p.at.some(Boolean)) out.push(`at ${set(p.at)}`);
  if (p.turn.some(Boolean)) out.push(`turned ${set(p.turn)}`);
  if (p.colour) { const name = NAMES_OF.get(p.colour); out.push(name && (BRINGS[name] || p.finish) === p.finish ? name : p.colour); }
  if (p.skin) out.push(p.skin);
  if (p.finish && BRINGS[NAMES_OF.get(p.colour)] !== p.finish) out.push(p.finish);
  for (const k of ['thick', 'bevel', 'arc', 'top']) if (p[k] !== undefined) out.push(`${k} ${short(p[k])}`);
  for (const h of p.holes || []) if (!Array.isArray(h[0])) out.push(`hole ${set(h)}`);
  if (p.smooth) out.push('smooth');
  if (p.hollow) out.push(`hollow ${short(p.hollow)}${p.lid === false ? ' open' : ''}`);
  if (p.pair) out.push(`mirror ${p.pair}`);
  for (const c of [p.copies, p.copies?.more]) if (c) out.push(c.step ? `x${c.n} along ${set(c.step)}` : `x${c.n} around ${c.axis}`);
  if (p.spin) out.push(`spins ${p.spin.axis} ${short(p.spin.secs)}s`);
  if (p.orbit) out.push(`orbits ${of(p.orbit.of)}${p.orbit.r ? ` ${short(p.orbit.r)}` : ''} ${short(p.orbit.secs)}s`);
  if (p.in) out.push(`in ${of(p.in)}`);
  if (p.cuts) out.push(`cut from ${of(p.cuts)}`);
  return `${p.quiet ? `(${p.name})` : p.name}: ${out.join(' ')}${p.note ? ` - ${p.note}` : ''}`;
}
/** All of them; the second of a pair comes with the first */
const linesOf = (parts) => parts.filter((p) => !p.of).map((p) => lineOf(p, parts));

/** Would hanging `id` on `on` close a circle? */
function circles(parts, id, on) {
  for (let at = on, n = 0; at && n < 60; n++) {
    if (at === id) return true;
    const p = parts.find((q) => q.id === at);
    at = p && (typeof p.in === 'string' && /^p\d+$/.test(p.in) ? p.in : /^p\d+$/.test(p.orbit?.of || '') ? p.orbit.of : null);
  }
  return false;
}

module.exports = { build, readPart, keyOf, lineOf, linesOf, other, SHAPES, COLOURS, SKINS, BRINGS, FINISH };
