'use strict';
// Reads the text a circuit is written in. One line for each thing, so that a change touches one line:
//
//   board uno
//   part led1 led red
//   part r1 resistor 220
//   net LED: board.13 r1.1
//   net N1: r1.2 led1.A
//   net GND: led1.C board.GND
//   sim press b1 at 1.0 for 0.2
//   --- sketch
//   void setup() { … }
//
// parse(text) => { board, parts: [{ id, type, lib, value, color, name, … }], nets: [{ name, pins: ['r1.1'], line, kind, volts }],
//   netOf: Map pin -> net, sims, notes, sketch, language, sketchLine, title }
// What is wrong is thrown as one { mend: true } error with the number of the line, what is wrong and the nearest right word.
const { BOARDS, BOARD_WORDS, PARTS, PART_WORDS, NAMED, LEDS, key } = require('./library');

const MOST = { lines: 700, parts: 60, letters: 60e3 };

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) for (let j = 1, last = i - 1, was; j <= b.length; j++, last = was) { was = row[j]; row[j] = Math.min(row[j] + 1, (j === 1 ? i : row[j - 1]) + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1)); if (j === b.length) row[0] = i; }
  return row[b.length];
}
/** The nearest of the words, or '' when nothing is near. */
const near = (word, list) => { const w = String(word).toLowerCase(), all = [...list].map((x) => [x, distance(w, String(x).toLowerCase()) - (String(x).toLowerCase().includes(w) || w.includes(String(x).toLowerCase()) ? 2 : 0)]).sort((a, b) => a[1] - b[1])[0]; return all && all[1] <= Math.max(2, w.length / 2) ? all[0] : ''; };
const meant = (word, list) => { const n = near(word, list); return n ? ` Did you mean “${n}”?` : ''; };

const SCALE = { p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, μ: 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, R: 1, r: 1, '': 1 };
/** 4.7k, 4k7, 220R, 220 ohm, 100nF, 9V, 2xAA as a number, or null */
function amount(text, unit) {
  const s = String(text).trim().replace(/,(?=\d)/g, '.').replace(/(?:ohms?|Ω|farads?|volts?)$/i, '').replace(unit === 'farad' ? /F$/i : unit === 'volt' ? /V$/i : /$^/, '').trim();
  if (unit === 'volt') { const aa = /^(\d)\s*x\s*(?:1\.5)?\s*(AAA?|C|D)?$/i.exec(s); if (aa) return Number(aa[1]) * 1.5; }
  let m = /^(\d+)([kKMRr])(\d+)$/.exec(s);
  if (m) return Number(`${m[1]}.${m[3]}`) * SCALE[m[2]];
  m = /^(\d*\.?\d+)\s*([pnuµμmkKMRr]?)$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * (unit === 'ohm' && m[2] === 'm' ? 1e6 : SCALE[m[2]]);
}

const bare = (s) => String(s).toUpperCase().replace(/^GPIO(?=\d)/, 'GPIO').trim();
/** The right name of a pin, or null */
function pinOf(lib, word) {
  const w = bare(word), p = lib.pins.find((x) => x.n.toUpperCase() === w) || lib.pins.find((x) => x.is.some((a) => a.toUpperCase() === w));
  return p ? p.n : null;
}
function boardPin(board, word) {
  const w = bare(word), hit = Object.keys(board.pins).find((n) => n.toUpperCase() === w);
  return hit || board.alias[w.toLowerCase()] || (/^GND[.\d_-]*$/.test(w) ? board.gnd[0] : null) || board.alias[w.toLowerCase().replace(/[.~]/g, '')] || null;
}

function parse(text) {
  const wrong = [], raw = String(text).replace(/\r\n?/g, '\n');
  if (raw.length > MOST.letters) throw no(['The source is too long.']);
  const lines = raw.split('\n'), cut = lines.findIndex((l) => /^\s*-{3,}\s*(?:sketch|code|main\.py|python|micropython|arduino)?\b.*$/i.test(l) && /-{3,}/.test(l));
  const head = cut < 0 ? lines : lines.slice(0, cut), sketch = cut < 0 ? '' : lines.slice(cut + 1).join('\n').replace(/^\s*```\w*\n|\n```\s*$/g, '').trim();
  const c = { title: '', board: null, breadboard: '', parts: [], nets: [], sims: [], notes: [], sketch, sketchLine: cut + 2, netOf: new Map(), byId: new Map() };
  const bad = (i, what) => wrong.push(`Line ${i + 1}: ${what}`);
  const later = [];
  head.slice(0, MOST.lines).forEach((line, i) => {
    const l = line.replace(/(^|\s)(?:#|\/\/).*$/, '').trim();
    if (!l) return;
    const m = /^(\S+?):?\s+(.*)$/.exec(l) || [null, l, ''], word = m[1].toLowerCase(), rest = m[2].trim();
    if (word === 'title') c.title = rest;
    else if (word === 'note' || word === 'notes') c.notes.push(rest);
    else if (word === 'breadboard') { if (/half|full|none|auto/i.test(rest)) c.breadboard = /half|full|none|auto/i.exec(rest)[0].toLowerCase().replace('auto', ''); else bad(i, 'a breadboard is half or full.'); }
    else if (word === 'board') {
      const k = key(rest.split(/\s+/)[0]), found = BOARDS[k] || BOARDS[BOARD_WORDS[k]] || BOARDS[BOARD_WORDS[key(rest)]];
      if (found) c.board = found; else if (BOARD_WORDS[k] !== 'none') bad(i, `there is no board “${rest}”. Use one of ${Object.keys(BOARDS).join(', ')}, or none.${meant(k, Object.keys(BOARDS))}`);
    } else if (word === 'part') part(rest, i);
    else if (word === 'net' || word === 'wire' || word === 'connect') later.push([word, rest, i]);
    else if (word === 'sim') c.sims.push({ text: rest, line: i });
    else if (/^\w+$/.test(word) && /\w+\.\S+/.test(rest)) later.push(['net', `${m[1]}: ${rest}`, i]); // "GND: r1.2 board.GND" is clear enough
    else bad(i, `“${word}” is not a word I know. A line begins with board, part, net, note, sim or title.${meant(word, ['board', 'part', 'net', 'note', 'sim', 'title', 'breadboard'])}`);
  });

  function part(rest, i) {
    const [id, type, ...more] = rest.split(/\s+/);
    if (!type) return bad(i, 'a part needs a name of its own and a type: part led1 led red');
    if (!/^[a-z][\w-]*$/i.test(id)) return bad(i, `“${id}” can’t be a name. Use letters and numbers, such as led1.`);
    if (/^board$/i.test(id) || BOARDS[key(id)]) return bad(i, `“${id}” is the word for the board. Give the part another name.`);
    if (c.byId.has(id.toLowerCase())) return bad(i, `there is already a part called ${id}.`);
    const lib = PART_WORDS.get(key(type)) || PART_WORDS.get(key(type).replace(/s$/, ''));
    if (!lib) return BOARDS[BOARD_WORDS[key(type)] || key(type)] ? bad(i, 'the board has a line of its own: board uno. Its pins are then board.13, board.GND.') : bad(i, `there is no part “${type}”.${meant(key(type), PART_WORDS.keys())} The parts are ${Object.keys(PARTS).join(', ')}.`);
    const p = { id, type: lib.key, lib, line: i, options: {} };
    const named = (NAMED[lib.key] || []).find((n) => [type, ...more].some((w) => w.toUpperCase().startsWith(n)));
    if (lib.named || named) p.name = named || lib.named;
    const left = [];
    for (const w of more) {
      const kv = /^(\w+)=(.+)$/.exec(w);
      if (kv) p.options[kv[1].toLowerCase()] = kv[2]; else left.push(w);
    }
    const all = [...left, p.options.value].filter(Boolean);
    if (lib.unit) {
      const value = amount(all.join(' '), lib.unit) ?? all.map((w) => amount(w, lib.unit)).find((v) => v !== null) ?? (lib.unit === 'volt' ? amount(type.replace(/^battery-?/i, ''), 'volt') : null);
      if (value > 0) p.value = value; else if (lib.value && !left.some((w) => /\d/.test(w))) p.value = lib.value; else return bad(i, `${id} needs ${lib.needs || 'a value'}: part ${id} ${lib.key} ${lib.unit === 'ohm' ? '220' : lib.unit === 'farad' ? '100uF' : '9V'}`);
      if (lib.key === 'resistor' && (p.value < 1 || p.value > 2.2e7)) bad(i, `a resistor of ${p.value} Ω can’t be bought. Values go from 1 to 22M.`);
    }
    if (lib.key === 'led') { const w = [...left, p.options.color].filter(Boolean).map((x) => x.toLowerCase().replace(/^warm.?white$/, 'warm').replace(/^(?:cool|cold).?white$/, 'white')); p.color = w.find((x) => LEDS[x]) || 'red'; const odd = w.find((x) => /^[a-z-]+$/.test(x) && !LEDS[x] && !/mm$|led/.test(x) && !/^(?:cool|cold|bright|clear|diffused?|super|ultra|high|low|power|light)$/.test(x)); if (odd) bad(i, `there is no ${odd} LED here. Colours: ${Object.keys(LEDS).join(', ')}.`); }
    if (lib.choice?.common) p.common = /anode/i.test([...left, p.options.common].join(' ')) ? 'anode' : 'cathode';
    if (lib.choice?.kind) p.kind = /active/i.test(`${type} ${left.join(' ')} ${p.options.kind || ''}`) && !/passive/i.test(`${type} ${left.join(' ')} ${p.options.kind || ''}`) ? 'active' : 'passive';
    if (lib.i2c) { p.address = (left.find((w) => /^0x[0-9a-f]{2}$/i.test(w)) || p.options.address || p.options.addr || lib.i2c).toLowerCase(); p.fixedAddress = p.address !== lib.i2c.toLowerCase(); }
    if (lib.count) p.count = Math.min(300, Math.max(1, parseInt(p.options.pixels || p.options.count || left.find((w) => /^\d+$/.test(w)) || lib.count, 10)));
    if (lib.key === 'capacitor') p.polar = p.value >= 1e-6 && !/ceramic|film/i.test(`${type} ${left.join(' ')}`);
    c.parts.push(p);
    c.byId.set(id.toLowerCase(), p);
    if (c.parts.length > MOST.parts) bad(i, `more than ${MOST.parts} parts are too many for one circuit here.`);
  }

  /** "r1.1" as the right name of a pin, "board.13" as "board.13"; null when it was wrong and has been said */
  function pin(word, i) {
    const m = /^([\w-]+)[.:](.+)$/.exec(word);
    if (!m) { bad(i, `“${word}” is no pin. Write part.pin, such as r1.1 or board.13.`); return null; }
    const [, id, p] = m;
    if (/^board$/i.test(id) || (c.board && (key(id) === c.board.key || BOARD_WORDS[key(id)] === c.board.key))) {
      if (!c.board) { bad(i, 'there is no board yet. Begin with a line such as: board uno'); return null; }
      const n = boardPin(c.board, p);
      if (!n) { bad(i, `the ${c.board.name} has no pin “${p}”.${meant(p, Object.keys(c.board.pins))} Its pins: ${Object.keys(c.board.pins).join(' ')}.`); return null; }
      return `board.${n}`;
    }
    const part2 = c.byId.get(id.toLowerCase());
    if (!part2) { bad(i, `there is no part “${id}”.${meant(id, [...c.byId.keys(), 'board'])}`); return null; }
    const n = pinOf(part2.lib, p);
    if (!n) { bad(i, `${part2.id} (${part2.lib.name}) has no pin “${p}”. Its pins: ${part2.lib.pins.map((x) => x.n).join(' ')}.`); return null; }
    return `${part2.id}.${n}`;
  }

  // Nets are read last, so that the order of the lines does not matter.
  const at = new Map(), nets = new Map();
  let count = 0;
  for (const [word, rest, i] of later) {
    const m = word === 'net' ? /^([^\s:]+)\s*:\s*(.*)$/.exec(rest) || (/^[^\s.]+\s/.test(rest) ? /^([^\s:]+)\s+(.*)$/.exec(rest) : null) : null, list = (m ? m[2] : rest).replace(/<?-+>|=>|→|—/g, ' ').split(/[\s,]+/).filter((w) => w && !/^(?:-+|to|and)$/i.test(w));
    if (word !== 'net' && list.length > 2) { bad(i, 'a chain of wires could mean that a part is bridged. Write each joint as a line of its own: net NAME: pin pin pin'); continue; }
    if (list.length < 1) { bad(i, 'this line joins nothing. Write: net NAME: r1.2 led1.A'); continue; }
    const pins = list.map((w) => pin(w, i)).filter(Boolean), name = m ? m[1] : '';
    let net = name && nets.get(name.toLowerCase());
    if (!net) { net = { name: name || `N${++count}`, given: !!name, pins: [], line: i }; if (name) nets.set(name.toLowerCase(), net); c.nets.push(net); }
    for (const p of pins) {
      const other = at.get(p);
      if (other === net) continue;
      if (other) { // the same pin in two nets joins them, which is what it means on a table too
        for (const q of other.pins) { at.set(q, net); if (!net.pins.includes(q)) net.pins.push(q); }
        if (!net.given && other.given) { net.name = other.name; net.given = true; } else if (net.given && other.given && !/^(?:board\.)/.test(p)) bad(i, `${p} is in two nets, “${net.name}” and “${other.name}”, which would join them. A leg belongs to one net: put it where it belongs, or list all pins of that joint in one line.`);
        c.nets = c.nets.filter((x) => x !== other);
        for (const [k, v] of nets) if (v === other) nets.set(k, net);
      } else { net.pins.push(p); at.set(p, net); }
    }
  }
  if (!c.parts.length && !wrong.length) wrong.push('There are no parts. Write them as: part led1 led red');
  if (!c.nets.length && !wrong.length) wrong.push('Nothing is connected. Write: net NAME: r1.2 led1.A');
  if (wrong.length) throw no(wrong);

  // Pins that are one inside the board or the part.
  const join = (a, b) => { const x = at.get(a), y = at.get(b); if (x && y && x !== y) { for (const q of y.pins) { at.set(q, x); x.pins.push(q); } c.nets = c.nets.filter((n) => n !== y); } };
  for (const [a, b] of c.board?.joined || []) join(`board.${a}`, `board.${b}`);
  if (c.board) for (const g of c.board.gnd.slice(1)) join(`board.${c.board.gnd[0]}`, `board.${g}`);
  if (c.board) for (const g of c.board.gnd) { const first = c.board.gnd.map((x) => at.get(`board.${x}`)).find(Boolean), own = at.get(`board.${g}`); if (own && first && own !== first) { first.pins.push(...own.pins); own.pins.forEach((q) => at.set(q, first)); c.nets = c.nets.filter((n) => n !== own); } }
  c.netOf = at;
  c.language = !sketch ? '' : /^\s*(?:from|import)\s+\w+|^\s*def\s+\w+\(.*\):|^while\s+(?:True|1)\s*:/m.test(sketch) && !/void\s+(?:setup|loop)/.test(sketch) ? 'python' : 'arduino';
  kinds(c);
  c.nets.sort((a, b) => a.line - b.line);
  const seen = new Set();
  for (const n of c.nets) { while (seen.has(n.name.toLowerCase())) n.name += '_'; seen.add(n.name.toLowerCase()); }
  return c;
}

/** Which nets are ground and which carry a fixed voltage. */
function kinds(c) {
  const b = c.board;
  for (const n of c.nets) { n.kind = 'signal'; n.volts = null; }
  if (b) for (const n of c.nets) for (const p of n.pins.filter((x) => x.startsWith('board.')).map((x) => x.slice(6))) {
    if (b.gnd.includes(p)) { n.kind = 'gnd'; n.volts = 0; } else if (b.rails[p] && n.kind !== 'gnd') { n.kind = 'power'; n.volts = b.rails[p]; n.from = p; }
  }
  const sources = c.parts.filter((p) => p.lib.source);
  sources.forEach((s, i) => {
    const minus = c.netOf.get(`${s.id}.-`), plus = c.netOf.get(`${s.id}.+`);
    if (minus && minus.kind === 'signal' && (!i || !b) && !sources.slice(0, i).some((o) => c.netOf.get(`${o.id}.+`) === minus)) { minus.kind = 'gnd'; minus.volts = 0; minus.apart = !!b; }
    if (plus && plus.kind === 'signal') { plus.kind = 'power'; plus.volts = s.value + (minus?.volts || 0); plus.from = s.id; }
  });
}

const no = (list) => Object.assign(new Error(list.length === 1 ? list[0] : `${list.length} things to put right:\n- ${list.slice(0, 12).join('\n- ')}`), { mend: true, list });

module.exports = { parse, amount, near, no, pinOf, boardPin };
