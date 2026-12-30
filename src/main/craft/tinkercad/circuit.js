'use strict';
// A circuit that has been planned (../circuit/breadboard.js) as steps for Tinkercad Circuits: what is placed when, which leg
// goes where, and the way of each wire with its bends. All that is hit by a pixel comes after the last change of the view.
const { BOARDS, hole } = require('./boards');
const { locate } = require('./canvas');
const { route, boxOf } = require('./wires');

// What the search box of the component list finds, and the name there. Written down from memory of the list, so the step says what to look for.
const LIST = {
  resistor: 'Resistor', led: 'LED', rgb: 'LED RGB', pot: 'Potentiometer', button: 'Pushbutton', switch: 'Slideswitch', capacitor: 'Capacitor', diode: 'Diode', npn: 'NPN Transistor', mosfet: 'nMOS Transistor',
  ldr: 'Photoresistor', tmp36: 'Temperature Sensor', buzzer: 'Piezo', servo: 'Micro Servo', motor: 'DC Motor', l293d: 'H-bridge Motor Driver', relay: 'Relay SPDT', relaycoil: 'Relay SPDT', sonar: 'Ultrasonic Distance Sensor', pir: 'PIR Sensor',
  soil: 'Soil Moisture Sensor', lcd: 'LCD 16 x 2 (I2C)', lcdpins: 'LCD 16 x 2', neopixel: 'NeoPixel', ir: 'IR Sensor', keypad: 'Keypad 4x4', battery: '9V Battery', '7segment': '7 Segment Display', '74hc595': '8-Bit Shift Register', uno: 'Arduino Uno R3',
};
const ELSEWHERE = /^(?:dht11|dht22|oled|mpu6050|rtc|ds18b20|stepper|joystick|encoder|lcd2004|l298n|esp32|pico|nano|mega|pump)$/;

const kindOf = (board) => (BOARDS[board] ? board : /mini|170/i.test(board) ? 'mini' : /full|830|large|63/i.test(board) ? 'full' : 'small');
const UNO_BODY = { x1: -11, x2: 16, y1: -0.9, y2: 19.9 }; // the board around its pins
/** The Uno as a box in the measure of the breadboard, for wires to go around. */
const unoBox = (board, uno) => boxOf([['x1', 'y1'], ['x2', 'y2'], ['x1', 'y2'], ['x2', 'y1']].map(([x, y]) => board.back(uno.put([UNO_BODY[x], UNO_BODY[y]]))), 0);

/**
 * @param plan { board, places: [{ part, type, value, pins: { name: 'a12' } }], wires: [{ from: 'a12', to: 'uno.13', color, net }] }
 * @param seen [[name, x, y]] as in ./canvas.js, once the parts are placed; without it there are no pixels yet
 * @returns { steps: [{ do, expect }], notes, ready }
 */
function plan({ board = 'small', places = [], wires = [], code = false }, seen = null) {
  const kind = kindOf(typeof board === 'string' ? board : board?.kind || 'small'), steps = [], notes = [], add = (what, expect) => steps.push({ do: what, expect });
  const usesUno = [...wires.flatMap((w) => [w.from, w.to]), ...places.flatMap((p) => Object.values(p.pins || {}))].some((n) => /^uno[.:]/i.test(n));
  const strange = [...places.flatMap((p) => Object.values(p.pins || {})), ...wires.flatMap((w) => [w.from, w.to])].filter((n) => !hole(n, kind) && !places.some((p) => String(n).startsWith(`${p.part}.`)));
  if (strange.length) throw new Error(`no such place on a ${BOARDS[kind].called}: ${[...new Set(strange)].join(', ')}`);
  for (const p of places) if (p.type === 'battery' && !/^9\b/.test(p.value || '9')) notes.push(`${p.part} has ${p.value}: take 1.5V Battery instead and set how many cells it has.`);
  for (const p of places) if (ELSEWHERE.test(p.type)) notes.push(`${p.part}: Tinkercad has no ${p.type}, as far as is known. Wokwi has it.`);

  // Chips first, since the others stand around them; then from left to right, so that nothing covers what comes next.
  const onBoard = places.filter((p) => Object.values(p.pins || {}).some((n) => hole(n, kind)?.at)), col = (p) => Math.min(...Object.values(p.pins).map((n) => hole(n, kind)?.at?.[0] ?? 99));
  const order = [...onBoard].sort((a, b) => (Object.keys(b.pins).length > 5) - (Object.keys(a.pins).length > 5) || col(a) - col(b)), beside = places.filter((p) => !onBoard.includes(p));

  const wanted = [...new Set([...onBoard.flatMap((p) => Object.values(p.pins)), ...wires.flatMap((w) => [w.from, w.to])])].filter((n) => hole(n, kind));
  const found = seen ? locate({ board: kind, seen, want: wanted }) : null, px = (n) => { const h = found?.at[n]; return h ? ` (${h.join(',')})` : ''; };
  if (!seen) {
    add(`click ${BOARDS[kind].called} in the list, then the middle of the canvas`, 'the board lies there, 1 on the left and j at the top');
    if (usesUno) add('search Arduino Uno R3, click it, then the canvas well below the board', 'the Uno stands apart from the board, its plug on the left');
    for (const p of beside) add(`search ${LIST[p.type] || p.type}, click it, then free canvas${p.value ? `; type ${p.value} in its panel` : ''}`, `${p.part} stands apart from all others`);
    add('key f, then scroll over the board until its holes are 12 or more pixels apart; leave the view alone from here on', 'the board and all it is wired to are in the picture');
    add(`zoom on the corners of the board, then: holes ${kind === 'small' ? '' : `${kind} `}a1=X,Y j1=X,Y a${BOARDS[kind].cols}=X,Y${BOARDS[kind].rail ? ' +t1=X,Y +b1=X,Y' : ''}${usesUno ? ' uno.13=X,Y uno.0=X,Y uno.A5=X,Y' : ''}: ${wanted.join(' ')}`, 'the pixels of every hole that is needed');
  }
  for (const p of order) {
    // Of a chip its two ends are enough: the others follow.
    const pins = Object.entries(p.pins), few = pins.length > 5 ? [pins[0], pins[pins.length / 2 - 1] || pins[1], pins.at(-1)] : pins;
    const legs = few.map(([n, h]) => `${n} in ${h}${px(h)}`).join(', ');
    add(`${LIST[p.type] ? `search ${LIST[p.type]}` : `search ${p.type}`}${p.value ? `, set ${p.value}` : ''}; put ${legs}`, `each leg of ${p.part} is in its hole: zoom to see it. If it lies the wrong way: key r, 30 degrees each`);
  }

  // The rails first: once + and - are right, all others are easy to check.
  const rank = (w) => (/^(?:5v|3v3|3\.3v|vcc|\+|vin|power)/i.test(w.net || '') ? 0 : /^(?:gnd|-|ground)/i.test(w.net || '') ? 1 : 2), lines = [...wires].sort((a, b) => rank(a) - rank(b));
  let bends = lines.map(() => []);
  if (found?.fits.board) {
    const { back, put } = found.fits.board, at = (n) => (found.at[n] ? back(found.at[n]) : null), known = lines.map((w) => ({ a: at(w.from), b: at(w.to) }));
    const bodies = order.map((p) => boxOf(Object.values(p.pins).map((n) => hole(n, kind)?.at).filter(Boolean), 0.35)), others = [];
    if (found.fits.uno) others.push(unoBox(found.fits.board, found.fits.uno));
    const can = known.map((k, i) => (k.a && k.b ? i : -1)).filter((i) => i >= 0), ways = route(can.map((i) => known[i]), { board: kind, bodies, others });
    can.forEach((i, k) => (bends[i] = ways[k].map((p) => put(p).map(Math.round))));
  }
  lines.forEach((w, i) => {
    const way = [w.from, ...bends[i].map((b) => b.join(',')), w.to].map((n) => (/^[\d,.-]+$/.test(n) ? `click ${n}` : `click ${found?.at[n] ? found.at[n].join(',') : n}`)).join('; ');
    add(`wire ${w.from} to ${w.to}: ${way}${w.color ? `; colour ${w.color} in its panel` : ''}`, `one wire from ${w.from}${px(w.from) && ''} to ${w.to}, no loose end`);
  });
  if (code) add('press Code, choose Text and Continue, click into the code; key ctrl+a; paste the sketch', 'the sketch is there from its first to its last line');
  add('press Start Simulation', 'it runs and no part shows a warning sign. Then press Stop Simulation');
  if (found) notes.push(...found.notes);
  return { steps, notes, ready: !!found && wanted.every((n) => found.at[n]), found };
}

/**
 * What ../circuit has worked out, in the names of Tinkercad. On its boards, as on real ones, 1 is on the left when j is at the top;
 * a plan drawn with a at the top has its rows renamed, or every chip would have to go in mirrored.
 * @param c from ../circuit/parse.js  @param p from ../circuit/breadboard.js  @param where from there too
 */
function fromCraft(c, p, where) {
  if (c.board && c.board.key !== 'uno') throw new Error(`Tinkercad has no ${c.board.name}, only the Arduino Uno. Wokwi has it: use the files of \`craft circuit\` there`);
  const turned = where(p.board, 'a1')[1] < where(p.board, 'j1')[1], { ohms, farads } = require('../circuit/library');
  const name = (h) => String(h).replace(/^board\./, 'uno.').replace(/^([a-j])(?=\d+$)/, (r) => (turned ? 'jihgfedcba'['abcdefghij'.indexOf(r)] : r));
  const value = (q) => (q.color || (!q.value ? '' : q.type === 'battery' ? `${q.value} V` : /cap/.test(q.type) ? farads(q.value) : ohms(q.value)));
  return {
    board: p.board === 'full' ? 'full' : 'small',
    places: p.places.map((q) => ({ part: q.part, type: q.type, value: value(c.parts.find((x) => x.id === q.part) || {}), pins: Object.fromEntries(Object.entries(q.pins).map(([k, h]) => [k, name(h)])) })),
    wires: p.wires.map((w) => ({ ...w, from: name(w.from), to: name(w.to) })),
    code: !!c.sketch,
  };
}

const lines = ({ steps, notes }) => [...steps.map((s, i) => `${i + 1}. ${s.do} | then: ${s.expect}`), ...notes.map((n) => `Note: ${n}`)].join('\n');

module.exports = { plan, lines, LIST, unoBox, fromCraft };
