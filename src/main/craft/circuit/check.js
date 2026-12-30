'use strict';
// Looks at a circuit and its sketch as a strict teacher would before anybody plugs it in. Each finding says what is wrong and
// why, and the fix with its value. Grave is what breaks a part or cannot work; the rest is advice.
//
//   check(circuit, sim) => { findings: [{ code, what, fix, grave, parts: [ids] }], leds: { led1: amperes }, supply: amperes }
//
// Nothing is guessed: a finding needs a number from ./solve.js, a fact from ./library.js or a pin that ./simulate.js saw used.
const { LEDS, NPN, FET, buy, ohms, milli } = require('./library');
const { Electric } = require('./solve');

const OUTS = ['out', 'write', 'pwm', 'tone', 'servo', 'dac'];
const volt = (v) => `${Number(v.toFixed(1))} V`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

function check(c, sim) {
  const found = [], b = c.board, e = sim?.electric || new Electric(c), told = new Set(), quiet = new Set();
  const say = (code, grave, what, fix, ...parts) => { const k = `${code}:${parts.join()}`; if (told.has(k)) return; told.add(k); found.push({ code, what, fix, grave, parts }); };
  const net = (p, pin) => c.netOf.get(`${typeof p === 'string' ? p : p.id}.${pin}`), wired = (p, pin) => (net(p, pin)?.pins.length || 0) > 1;
  const members = (n) => (n?.pins || []).map((x) => { const at = x.indexOf('.'), id = x.slice(0, at); return { id, pin: x.slice(at + 1), part: id === 'board' ? null : c.byId.get(id.toLowerCase()), ref: x }; });
  const uses = sim?.uses || new Map(), is = (n, ...how) => how.some((h) => uses.get(n)?.has(h)), label = (n) => (b.key === 'pico' ? n : `pin ${n}`);
  const freeWith = (can) => Object.values(b.pins).find((p) => p.gpio && p.does.has(can) && !p.avoid && !p.warn && !p.inputOnly && !wired('board', p.n) && !uses.has(p.n))?.n;
  const board = (n) => members(n).filter((m) => m.id === 'board' && b.pins[m.pin].gpio);

  // ---------- shorts ----------
  for (const n of c.nets) {
    const gnd = [], plus = [];
    for (const m of members(n)) {
      if (m.id === 'board') { if (b.gnd.includes(m.pin)) gnd.push(['the ground of the board', 0]); else if (b.rails[m.pin] && !['VIN', 'VSYS'].includes(m.pin)) plus.push([`the ${m.pin} pin`, b.rails[m.pin]]); } else if (m.part.lib.source) { if (m.pin === '-') gnd.push([`the minus of ${m.id}`, 0]); else plus.push([`the plus of ${m.id}`, m.part.value]); }
    }
    if (gnd.length && plus.length && !(gnd.every((g) => /minus/.test(g[0])) && plus.every((g) => /plus of/.test(g[0])))) say('short', true, `Short circuit: ${gnd[0][0]} and ${plus[0][0]} are joined in the net ${n.name}`, 'Put plus and ground into two different nets', n.name);
    else if (new Set(plus.map((p) => p[1])).size > 1) say('short', true, `Two different voltages are joined in the net ${n.name}: ${list(plus.map((p) => `${p[0]} with ${volt(p[1])}`))}`, 'Give each voltage a net of its own. Only the grounds are joined', n.name);
    else if (plus.length > 1 && plus.some((p) => /plus of/.test(p[0])) && plus.some((p) => /pin/.test(p[0]))) say('short', true, `${plus.find((p) => /plus of/.test(p[0]))[0]} is on ${plus.find((p) => /pin/.test(p[0]))[0]}, so two supplies work against each other`, 'Keep the plus of the battery apart from the 5V pin, and join only the grounds', n.name);
  }
  for (const p of c.parts) {
    const legs = p.lib.pins.map((x) => x.n);
    if (legs.length === 2 || p.type === 'button') if (wired(p, legs[0]) && net(p, legs[0]) === net(p, legs[1])) say('bridged', true, `Both legs of ${p.id} are in the net ${net(p, legs[0]).name}, so it is bridged and does nothing`, 'Put its two legs into two different nets', p.id);
    if (p.type === 'battery' && c.nets.some((n) => n === net(p, '+') && n.kind === 'gnd')) say('reversed', true, `${p.id} is the wrong way round: its plus is at ground`, 'Swap + and -', p.id);
    if (p.type === 'diode' && net(p, 'A')?.kind === 'power' && net(p, 'K')?.kind === 'gnd') say('short', true, `${p.id} lets the current run straight from plus to ground`, `Turn ${p.id} round: the side with the stripe (K) belongs at plus`, p.id);
  }
  const shorted = found.some((f) => f.code === 'short' || (f.code === 'reversed'));

  // ---------- legs that hang loose ----------
  const need = (p, pins, why = '') => { const open = pins.filter((n) => !wired(p, n)); if (open.length) say('loose', true, open.length === pins.length && pins.length > 1 && p.lib.pins.every((x) => !wired(p, x.n)) ? `${p.id} (${p.lib.name}) is not connected at all` : `${p.id} (${p.lib.name}): ${list(open)} ${open.length > 1 ? 'are' : 'is'} not connected${why}`, 'Add a net for each open leg, or leave the part out', p.id); };
  for (const p of c.parts) {
    const t = p.type;
    if (['l293d', 'l298n'].includes(t)) {
      const a = t === 'l293d', pairs = a ? [['EN1', 'IN1', 'OUT1'], ['EN1', 'IN2', 'OUT2'], ['EN2', 'IN3', 'OUT3'], ['EN2', 'IN4', 'OUT4']] : [['', 'IN1', 'OUT1'], ['', 'IN2', 'OUT2'], ['', 'IN3', 'OUT3'], ['', 'IN4', 'OUT4']];
      const pins = new Set(a ? ['VCC', 'VS', 'GND1'] : ['12V', 'GND']);
      for (const [en, i, o] of pairs) if (wired(p, o)) { if (en) pins.add(en); pins.add(i); }
      if (!pairs.some(([, , o]) => wired(p, o))) say('loose', true, `Nothing hangs on the outputs of ${p.id}`, 'Connect the motor to OUT1 and OUT2', p.id);
      if (a && !wired(p, 'GND1') && ['GND2', 'GND3', 'GND4'].some((n) => wired(p, n))) pins.delete('GND1');
      need(p, [...pins]);
    } else if (t === 'switch') { if (!wired(p, '2') || (!wired(p, '1') && !wired(p, '3'))) need(p, ['2', '1']); } else if (t === 'pot') { need(p, ['W']); if (!wired(p, '1') && !wired(p, '3')) need(p, ['1', '3']); else if ((!wired(p, '1') || !wired(p, '3')) && board(net(p, 'W')).length) need(p, wired(p, '1') ? ['3'] : ['1'], ', so the voltage at the wiper does not follow the knob'); } else if (t === 'rgb') { need(p, ['COM']); if (!['R', 'G', 'B'].some((n) => wired(p, n))) need(p, ['R', 'G', 'B']); } else if (t === '7segment') { if (!wired(p, 'COM') && !wired(p, 'COM2')) need(p, ['COM']); need(p, ['A', 'B', 'C', 'D', 'E', 'F', 'G']); } else if (t === 'relaycoil') need(p, ['COIL1', 'COIL2']);
    else if (t === 'relay') need(p, ['VCC', 'GND', 'IN']);
    else if (t === 'keypad') need(p, p.lib.pins.map((x) => x.n).filter((n) => n !== 'C4'));
    else if (t === 'lcdpins') { need(p, ['VSS', 'VDD', 'RS', 'RW', 'E', 'D4', 'D5', 'D6', 'D7']); if (!wired(p, 'V0')) say('contrast', false, `The contrast pin V0 of ${p.id} is open, so the letters are hardly seen`, 'Put V0 on the wiper of a 10 kΩ potentiometer between 5V and GND', p.id); } else if (t === 'soil') { need(p, ['VCC', 'GND']); if (!wired(p, 'AO') && !wired(p, 'DO')) need(p, ['AO']); } else if (t === '74hc595') { need(p, ['VCC', 'GND', 'DS', 'SHCP', 'STCP']); if (!wired(p, 'OE')) say('loose', true, `OE of ${p.id} is open, so its outputs come and go as they like`, 'Put OE on GND', p.id, 'OE'); if (!wired(p, 'MR')) say('loose', true, `MR of ${p.id} is open, so it empties itself at random`, 'Put MR on 5V', p.id, 'MR'); } else need(p, p.lib.pins.map((x) => x.n).filter((n) => !p.lib.open.includes(n)));
  }

  // ---------- grounds and supplies ----------
  const main = b && c.nets.find((n) => n.kind === 'gnd' && n.pins.some((x) => x.startsWith('board.')));
  if (b) for (const p of c.parts.filter((x) => x.lib.source)) {
    const minus = net(p, '-');
    if (minus && minus !== main && minus.kind === 'gnd') say('ground', true, `The minus of ${p.id} is not joined with the ground of the board, so the current from the pins has no way back`, `Put ${p.id}.- into the same net as board.GND`, p.id);
    const plus = net(p, '+');
    if (plus?.pins.includes('board.VIN') && p.value < 7) say('low', false, `${volt(p.value)} at VIN is too little: the regulator needs at least 7 V to make 5 V`, 'Use 9 V, or feed the board by USB', p.id);
    if (plus?.pins.includes('board.VIN') && p.value > 12) say('high', true, `${volt(p.value)} at VIN makes the regulator too hot`, 'Use 7 to 12 V', p.id);
  }
  for (const p of c.parts) for (const pin of p.lib.pins.filter((x) => x.role === '+' && !['VS', '12V'].includes(x.n))) {
    const v = net(p, pin.n)?.volts;
    if (v === undefined || v === null || shorted) continue;
    const [least, most] = p.lib.volts || [3, 5.5];
    if (v > most + 0.01) say('high', true, `${p.id} (${p.lib.name}) gets ${volt(v)} and bears at most ${volt(most)}`, p.type === 'servo' ? 'Feed the servo with 5 to 6 V, such as four AA cells' : `Put ${pin.n} on ${volt(Math.min(5, most))}`, p.id);
    else if (v < least - 0.01) say('low', true, `${p.id} (${p.lib.name}) gets ${volt(v)} and needs at least ${volt(least)}`, `Put ${pin.n} on 5 V`, p.id);
  }

  // ---------- coils ----------
  for (const p of c.parts.filter((x) => x.lib.coil)) {
    const [x, y] = p.lib.coils || ['1', '2'], ends = [net(p, x), net(p, y)];
    if (!ends[0] || !ends[1]) continue;
    const pin = ends.flatMap(board)[0], name = { motor: 'motor', pump: 'pump', relaycoil: 'relay' }[p.type], mA = p.lib.mA;
    if (pin && p.type !== 'relaycoil' ? true : pin) {
      quiet.add(pin.pin);
      say('coil', true, `The ${name} ${p.id} hangs straight on ${label(pin.pin)}. It draws about ${mA} mA${p.lib.peak ? ` and ${p.lib.peak} mA when it starts` : ''}, a pin gives ${b.pinMa} mA, and its voltage peaks kill the pin`, `Switch it with a transistor (2N2222 with 1 kΩ at the base, or an IRLZ44N) and a diode 1N4007 across the ${name}${p.type === 'motor' ? ', or use an L293D driver, which has the diodes inside' : ''}`, p.id);
      continue;
    }
    const other = ends.map((n) => members(n).find((m) => (m.part?.type === 'npn' && m.pin === 'C') || (m.part?.type === 'mosfet' && m.pin === 'D')));
    const k = other.findIndex(Boolean);
    if (k >= 0) {
      const sw = ends[k], feed = ends[1 - k], over = c.parts.find((d) => d.type === 'diode' && ((net(d, 'A') === sw && net(d, 'K') === feed) || (net(d, 'K') === sw && net(d, 'A') === feed)));
      if (!over) say('diode', true, `There is no diode across the ${name} ${p.id}. When ${other[k].id} switches off, the coil makes a voltage peak that breaks the transistor`, `Add a diode 1N4007 across ${p.id}: K (the stripe) at ${feed.name}, A at ${sw.name}`, p.id);
      else if (net(over, 'A') !== sw) say('diode', true, `The diode ${over.id} across ${p.id} is the wrong way round and makes a short circuit when ${other[k].id} switches on`, `Turn it: K (the stripe) at ${feed.name}, A at ${sw.name}`, over.id);
      if (b && feed.kind === 'power' && feed.from === '5V' && !shorted) say('noise', false, `The ${name} ${p.id} runs from the 5V pin. Its ${p.lib.peak || mA} mA at the start can make the board restart`, 'Give it a battery of its own, with the grounds joined', p.id);
    }
  }

  // ---------- transistors ----------
  const loadOf = (n) => members(n).map((m) => (m.part?.lib.coil ? m.part.lib.mA / 1e3 : m.part?.lib.mA && ['servo', 'neopixel', 'stepper'].includes(m.part.type) ? m.part.lib.mA / 1e3 : 0)).reduce((x, y) => x + y, 0);
  for (const p of c.parts.filter((x) => x.type === 'npn' || x.type === 'mosfet')) {
    const [g, d, s] = p.type === 'npn' ? ['B', 'C', 'E'] : ['G', 'D', 'S'];
    if (net(p, d)?.kind === 'gnd' && net(p, s) && net(p, s).kind !== 'gnd') say('swapped', true, `${d} and ${s} of ${p.id} are swapped`, `${s} belongs at GND, ${d} at the load`, p.id);
    if (p.type === 'npn') {
      const pin = board(net(p, g))[0], amps = Math.max(0.02, loadOf(net(p, d))), base = Math.max(220, Math.min(4700, buy((b?.volts || 5) - 0.8 > 0 ? ((b?.volts || 5) - 0.8) / (amps / 30) * 0.8 : 1000)));
      if (pin) { quiet.add(pin.pin); say('base', true, `The base of ${p.id} hangs straight on ${label(pin.pin)}: far too much current for the pin and the transistor`, `Put ${ohms(amps < 0.05 ? 1000 : Math.min(1000, base))} between the pin and the base`, p.id); }
      if (loadOf(net(p, d)) * 1e3 > (NPN[p.name]?.[0] || 600)) say('weak', true, `${p.id} (${p.name}) bears ${NPN[p.name][0]} mA, the load draws ${Math.round(loadOf(net(p, d)) * 1e3)} mA`, 'Use a 2N2222 up to 600 mA, or an IRLZ44N for more', p.id);
    } else {
      const v = b ? b.volts : 5, [, full] = FET[p.name] || [2, 4.5];
      if (board(net(p, g)).length && v < full - 0.3 && full > 5) say('gate', true, `${p.id} (${p.name}) needs ${full} V at its gate to switch on fully; the pin gives ${volt(v)}. It gets hot and gives little`, 'Use a logic-level type such as IRLZ44N', p.id);
      if (board(net(p, g)).length && !members(net(p, g)).some((m) => m.part?.type === 'resistor') && !c.parts.some((r) => r.type === 'resistor' && [net(r, '1'), net(r, '2')].includes(net(p, g)))) say('gate', false, `The gate of ${p.id} hangs open until the sketch has started, so the load may run on its own`, 'Add 10 kΩ from the gate to GND', p.id, 'pull');
    }
  }

  // ---------- the states that are looked at ----------
  const modes = {}, outsAll = [];
  if (b) for (const [n, how] of uses) { if (OUTS.some((h) => how.has(h)) && !b.pins[n].inputOnly) outsAll.push(n); else if (how.has('pull') && !b.pins[n].inputOnly) modes[n] = { pull: true }; else if (how.has('down')) modes[n] = { down: true }; }
  const low = Object.fromEntries(outsAll.map((n) => [n, { drive: 0 }])), rest = { ...low, ...modes };
  const all = (f) => Object.fromEntries(c.parts.map((p) => [p.id, f(p)]).filter((x) => x[1]));
  const hands = [{}, all((p) => ({ button: { pressed: true }, switch: { right: true }, pot: { at: 0 }, soil: { at: 1 }, ldr: { light: 1 }, joystick: { pressed: true, x: 1, y: 1 }, pir: { motion: true }, thermistor: { degrees: 0 } })[p.type]), all((p) => ({ pot: { at: 1 }, ldr: { light: 1000 }, soil: { at: 1 }, joystick: { x: 0, y: 0 }, thermistor: { degrees: 60 }, button: { pressed: true } })[p.type])];
  const outs = { ...Object.fromEntries(c.parts.filter((p) => p.type === 'sonar').map((p) => [`${p.id}.ECHO`, 5])), ...Object.fromEntries(c.parts.filter((p) => p.type === '74hc595').map((p) => [p.id, 255])) };
  const made = [];
  for (const inputs of hands) { made.push({ pins: rest, inputs, outs }); if (outsAll.length > 1) made.push({ pins: { ...rest, ...Object.fromEntries(outsAll.map((n) => [n, { drive: b.volts }])) }, inputs, outs, crowd: true }); for (const n of outsAll) made.push({ pins: { ...rest, [n]: { drive: b.volts } }, inputs, outs }); }
  const real = (sim?.states || []).filter((s, i, a) => a.length < 90 || i % Math.ceil(a.length / 90) === 0);
  const solve = (s) => { try { const r = e.solve(s); return r.bad ? null : r; } catch { return null; } };
  const seen = shorted ? [] : [...made, ...real].map((s) => ({ s, r: solve(s), real: real.includes(s) })).filter((x) => x.r);

  // ---------- LEDs ----------
  const leds = {};
  const lights = c.parts.flatMap((p) => (p.type === 'led' ? [[p, '', p.color, 'A', 'C']] : p.type === 'rgb' ? [['R', 'red'], ['G', 'pure-green'], ['B', 'blue']].map(([n, col]) => [p, n, col, ...(p.common === 'anode' ? ['COM', n] : [n, 'COM'])]) : p.type === '7segment' ? ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'].map((n) => [p, n, 'red', ...(p.common === 'anode' ? ['COM', n] : [n, 'COM'])]) : []));
  const noLimit = (n, far = new Set()) => { // does this net reach a pin or a supply without any resistor in between?
    void far;
    return n && (n.kind !== 'signal' || board(n).length > 0 || members(n).some((m) => m.part && m.part.lib.pins.find((x) => x.n === m.pin)?.role === 'out'));
  };
  for (const [p, sub, color, plus, minus] of lights) {
    const a = net(p, plus), z = net(p, minus), id = sub ? `${p.id}.${sub}` : p.id, who = sub ? `${p.id} (${sub})` : p.id;
    if (!wired(p, plus) || !wired(p, minus) || shorted) continue;
    let most = 0, by = null;
    for (const x of seen.filter((y) => !y.s.crowd || y.real)) { const i = x.r.part[id]?.a || 0; if (i > most) { most = i; by = x; } }
    leds[id] = most;
    const vf = LEDS[color][0], from = by ? Math.max(...[...c.nets.filter((n) => n.volts).map((n) => n.volts), ...Object.values(by.s.pins).map((m) => m.drive || 0)].filter((v) => v <= Math.max(b?.volts || 0, a.volts || 0, ...c.nets.filter((n) => n.kind === 'power' && !b).map((n) => n.volts)) + 0.01)) : b?.volts || 5, target = from > 4 ? 0.015 : 0.01, right = buy(Math.max(10, (from - vf) / target));
    const bare = noLimit(a) && noLimit(z);
    if (most > 0.0215) {
      board(a).concat(board(z)).forEach((m) => quiet.add(m.pin));
      if (bare) say('resistor', true, `${who} has no resistor. About ${milli(most)} would flow, more than the LED (20 mA)${board(a).length + board(z).length ? ' and the pin bear' : ' bears'}`, `Put ${ohms(right)} in line with ${p.id}: (${volt(from)} - ${volt(vf)}) / ${Math.round(target * 1e3)} mA`, p.id);
      else say('resistor', most > 0.03, `The resistor of ${who} is too small: ${milli(most)} flow, an LED bears 20 mA`, `Use ${ohms(right)}`, p.id);
    } else if (most < 0.0004) {
      let turned = 0;
      const e2 = new Electric({ ...c, netOf: new Map([...c.netOf].map(([k, n]) => [k === `${p.id}.${plus}` ? `${p.id}.${minus}` : k === `${p.id}.${minus}` ? `${p.id}.${plus}` : k, n])) });
      if (p.type === 'led') for (const x of seen.slice(0, 60)) { const r = e2.solve(x.s); if (!r.bad) turned = Math.max(turned, r.part[id]?.a || 0); }
      const line = [...members(a), ...members(z)].find((m) => m.part?.type === 'resistor' && m.part.value > 3000)?.part;
      if (turned > 0.001 || (a.kind === 'gnd' && p.type === 'led')) say('reversed', true, `${p.id} is the wrong way round, so it never lights`, 'Swap A and C: A (the long leg) goes towards plus', p.id);
      else if (line && most > 1e-6) say('dim', false, `${who} hardly glows: only ${milli(most)} flow through ${line.id} with ${ohms(line.value)}`, `Use ${ohms(right)} for ${line.id}`, p.id);
      else if (sim?.ok || !b) say('dark', true, p.type === 'led' ? `No current ever flows through ${p.id}, so it never lights` : `${who} never lights`, 'Follow the way from plus through the resistor and the LED to ground: something in it is missing or is not switched on by the sketch', p.id, sub);
    } else if (most < 0.0012) { const line = [...members(a), ...members(z)].find((m) => m.part?.type === 'resistor')?.part; if (line && line.value > 1500) say('dim', false, `${who} glows only weakly with ${milli(most)}`, `Use ${ohms(right)} for ${line.id} instead of ${ohms(line.value)}`, p.id); }
    if (p.type === 'rgb' && bare === false && noLimit(a) !== noLimit(z) && members(net(p, 'COM')).some((m) => m.part?.type === 'resistor') && noLimit(net(p, sub))) say('shared', false, `The three colours of ${p.id} share one resistor, so each changes the others`, `Give R, G and B a resistor of their own, ${ohms(right)}, and put COM straight on ${p.common === 'anode' ? '5V' : 'GND'}`, p.id);
  }

  // ---------- currents ----------
  const count = sim?.ok ? seen.filter((x) => x.real || !x.s.crowd) : seen.filter((x) => !x.s.crowd);
  let supply = 0;
  if (b && !shorted) {
    const worst = {};
    let sum = 0;
    for (const x of count) {
      let pins = 0;
      for (const [n, i] of Object.entries(x.r.pin)) { worst[n] = Math.max(worst[n] || 0, Math.abs(i)); pins += Math.abs(i); }
      if (x.real || !sim?.ok) sum = Math.max(sum, pins);
      for (const [k, i] of Object.entries(x.r.source)) if (/^rail:/.test(k)) worst[k] = Math.max(worst[k] || 0, i);
      supply = Math.max(supply, Object.entries(x.r.source).filter(([k]) => /^rail:/.test(k)).reduce((n, [, i]) => n + i, 0) + pins);
    }
    for (const [n, i] of Object.entries(worst)) {
      if (n.startsWith('rail:')) {
        const r = n.slice(5), most = b.railMa[r], big = members(c.netOf.get(`board.${r}`)).filter((m) => m.part?.lib.mA >= 100).map((m) => m.id);
        if (i * 1e3 > most) say('budget', true, i > 3 ? `${r} is as good as short-circuited: ${milli(i)} would flow` : `The parts on ${r} draw ${milli(i)}; the board gives ${most} mA there`, i > 3 ? 'Look for a way from plus to ground without a part in it' : `Feed ${big.length ? list(big) : 'the large loads'} from a supply of their own (5 V, 2 A) and join the grounds`, r);
      } else if (!quiet.has(n)) {
        if (i * 1e3 > b.pinMax) say('pin', true, `${label(n)[0].toUpperCase()}${label(n).slice(1)} would have to carry ${milli(i)}; more than ${b.pinMax} mA destroys it`, 'Put a resistor or a transistor in between', n);
        else if (i * 1e3 > b.pinMa * 1.12) say('pin', false, `${label(n)[0].toUpperCase()}${label(n).slice(1)} carries ${milli(i)}; ${b.pinMa} mA is what it should not exceed for long`, 'Use a larger resistor, or a transistor', n);
      }
    }
    if (sum * 1e3 > b.allMa) say('budget', true, `All pins together carry ${milli(sum)}; the ${b.name} bears ${b.allMa} mA`, 'Use larger resistors, or switch the loads with transistors', 'pins');
    const strong = c.parts.filter((p) => ['servo', 'stepper'].includes(p.type) && members(net(p, p.lib.pins.find((x) => x.role === '+').n)).some((m) => m.id === 'board'));
    if (strong.filter((p) => p.type === 'servo').length > 1 && !told.has('budget:5V')) say('budget', true, `${list(strong.map((p) => p.id))} hang on the 5V pin. Each servo draws up to 650 mA when it starts, the board gives ${b.railMa['5V'] || 450} mA`, 'Feed the servos from a supply of their own (5 V, 2 A) and join the grounds', 'servos');
    for (const p of c.parts.filter((x) => x.type === 'neopixel' && x.count * 60 > (b.railMa['5V'] || 450) + 60 && members(net(x, 'VCC')).some((m) => m.id === 'board'))) if (!told.has('budget:5V')) say('budget', false, `${p.count} pixels draw up to ${Math.round(p.count * 0.06 * 10) / 10} A in full white; the 5V pin gives ${b.railMa['5V'] || 450} mA`, `Give the strip a supply of its own, or keep it dim with setBrightness(${Math.max(20, Math.floor(255 * 400 / (p.count * 60)))})`, p.id);
  }
  for (const x of seen) for (const p of c.parts) {
    const r = x.r.part[p.id];
    if (p.type === 'npn' && r?.base > 0.0002 && r.a > 0.015 && r.v > 1.2 && net(p, 'E')?.kind === 'gnd') { const rb = c.parts.find((q) => q.type === 'resistor' && [net(q, '1'), net(q, '2')].includes(net(p, 'B'))); if (rb && rb.value > 1000) say('base', true, `${p.id} does not switch on fully: ${ohms(rb.value)} at the base is too much for ${milli(r.a)}, and it gets hot`, 'Use 1 kΩ, or an IRLZ44N', p.id, 'sat'); }
    if (p.type === 'capacitor' && p.polar) { const v = x.r.volts(`${p.id}.+`) - x.r.volts(`${p.id}.-`); if (v < -0.6) say('reversed', true, `${p.id} is the wrong way round: an electrolytic capacitor can burst that way`, 'Swap + and -: the side with the stripe goes to ground', p.id); }
  }

  // ---------- the pins of the board ----------
  if (b) {
    const radio = /#include\s*<(?:WiFi|BluetoothSerial|BLE|esp_now|HTTPClient|WebServer|PubSubClient)|^\s*(?:import|from)\s+(?:network|bluetooth|espnow)/m.test(c.sketch), servoUsed = [...uses.values()].some((h) => h.has('servo')), toneUsed = [...uses.values()].some((h) => h.has('tone'));
    for (const p of Object.values(b.pins).filter((x) => wired('board', x.n))) {
      const n = p.n, name = label(n), Name = name[0].toUpperCase() + name.slice(1), others = members(c.netOf.get(`board.${n}`)).filter((m) => m.ref !== `board.${n}`);
      if (p.avoid) say('flash', true, `${Name} ${p.avoid}`, `Use ${label(freeWith('pwm') || '23')} instead`, n);
      if (!p.gpio || p.avoid) continue;
      if (c.netOf.get(`board.${n}`).kind !== 'signal') { if (is(n, ...OUTS)) say('driven', true, `${Name} is an output in the sketch and is joined with ${c.netOf.get(`board.${n}`).name}: a short circuit as soon as it switches`, 'Take the pin out of that net, or make it an input', n); continue; }
      // Voltage: what the pin gets from outside, when it does not drive by itself.
      const max = Math.max(0, ...seen.filter((x) => x.s.pins[n]?.drive === undefined).map((x) => x.r.volts(`board.${n}`) ?? 0));
      if (max > b.bears) {
        const from = others.find((m) => m.part?.type === 'sonar' || m.part?.lib.gives === 5) || others.find((m) => m.part && m.part.lib.pins.find((x) => x.n === m.pin)?.role === 'out');
        const sig = others.some((m) => m.part?.type === 'encoder' || m.part?.type === 'joystick' || m.part?.type === 'pot' || m.part?.type === 'soil' || m.part?.type === 'dht11' || m.part?.type === 'dht22');
        say('volts', true, `${Name} gets ${volt(max)}${from ? ` from ${from.id}.${from.pin}` : ''}; the ${b.name} bears ${b.volts} V`, sig ? `Feed ${others.find((m) => m.part).id} from the 3V3 pin instead of 5 V` : `Bring it down with two resistors: 1 kΩ from ${from ? `${from.id}.${from.pin}` : 'the 5 V side'} to the pin, and 2 kΩ from the pin to GND`, n);
      }
      if (n === '12' && b.key === 'esp32') { const v = solve({ pins: {}, inputs: {}, outs: {} })?.volts('board.12'); if (v > 1.5) say('boot', true, 'GPIO12 is pulled up while the ESP32 boots, so it will not start', 'Use another pin, such as 13 or 27', n); }
      if (p.warn === undefined || !/USB/.test(p.warn)) { /* nothing to say */ } else if (/Serial\.begin/.test(c.sketch)) say('serial', true, `${Name} ${p.warn}, so what is connected there disturbs both`, `Use ${label(freeWith('int') || freeWith('pwm') || '4')} instead`, n);
      const mine = others.filter((m) => m.part);
      if (is(n, ...OUTS)) {
        const against = mine.find((m) => m.part.lib.pins.find((x) => x.n === m.pin)?.role === 'out');
        if (against) say('against', true, `${Name} is an output in the sketch, but ${against.id}.${against.pin} is an output too`, against.part.type === 'sonar' ? 'TRIG is written to, ECHO is read: swap the two pins in the sketch' : `Read this pin instead of writing to it`, n);
        const twin = members(c.netOf.get(`board.${n}`)).find((m) => m.id === 'board' && m.pin !== n && is(m.pin, ...OUTS));
        if (twin) say('against', true, `${Name} and ${label(twin.pin)} are both outputs and are joined`, 'Give each pin a net of its own', [n, twin.pin].sort().join());
      }
      if (sim?.ok && !uses.has(n) && mine.length && !p.does.has('zz')) {
        const wants = mine.some((m) => ['SDA', 'SCL'].includes(m.pin));
        say('unused', true, `${Name} is wired to ${list(mine.slice(0, 3).map((m) => m.ref))}, but the sketch never uses it`, wants ? 'Use the display or sensor in the sketch, or leave its wires out' : `Use ${name} in the sketch, or take the wire away`, n);
      }
    }
    // randomSeed(analogRead(A0)) wants a pin in the air, that is what makes it random.
    const onlySeed = (n) => { const all = [...(c.sketch || '').matchAll(/(randomSeed\s*\(\s*)?analogRead\s*\(\s*(\w+)/g)], at = (w) => { const v = new RegExp(`\\b${w}\\s*(?:=\\s*|\\s)(A?\\d+)\\b`).exec(c.sketch)?.[1] || w; return v === n || `A${v}` === n || b.pins[n]?.n === v; }, mine = all.filter((m) => at(m[2])); return mine.length > 0 && mine.every((m) => m[1]); };
    // What should light up, sound or turn, and never did although the whole run was gone through.
    if (sim?.ok && !sim.cutShort) for (const [n, l] of Object.entries(sim.pins)) {
      if (l.some((x) => x[1] > 0) || !is(n, ...OUTS) || !wired('board', n)) continue;
      const reach = new Set(), go = (m, deep) => { for (const x of members(m)) if (x.part && !reach.has(x.part)) { if (['led', 'rgb', 'buzzer', 'relay', 'relaycoil', 'motor', 'pump', 'npn', 'mosfet'].includes(x.part.type)) reach.add(x.part); else if (x.part.type === 'resistor' && deep) go(net(x.part, x.pin === '1' ? '2' : '1'), deep - 1); } };
      go(c.netOf.get(`board.${n}`), 1);
      const low = [...reach].filter((p) => !(p.type === 'led' && net(p, 'A')?.kind === 'power') && p.common !== 'anode' && !(p.type === 'relay')); // those that are on when the pin is low
      if (low.length) say('never', false, `${label(n)[0].toUpperCase()}${label(n).slice(1)} (${list(low.map((p) => p.id))}) never went on in the simulated run`, 'Look at the threshold and the condition; if they are right, let the sim lines reach them', n, 'never');
    }
    for (const [n, how] of uses) {
      const p = b.pins[n], name = label(n), Name = name[0].toUpperCase() + name.slice(1), n1 = c.netOf.get(`board.${n}`);
      if (!wired('board', n) && !onlySeed(n) && !(b.led && (n === b.led || n === `GP${b.led}`)) && p.gpio) say('unwired', true, `The sketch uses ${name}, but nothing is connected to it`, `Connect it, or take it out of the sketch`, n);
      if ((how.has('pwm')) && !p.does.has('pwm')) say('pwm', true, `${Name} can’t dim: the ${b.name} has no PWM there, so analogWrite only switches it on or off`, `Use ${label(freeWith('pwm') || '9')}. PWM pins: ${Object.values(b.pins).filter((x) => x.does.has('pwm')).map((x) => x.n).slice(0, 14).join(', ')}`, n);
      if (how.has('adc') && !p.does.has('adc')) { if (b.key === 'esp32' && p.does.has('adc2')) { if (radio) say('adc2', true, `${Name} can’t be read as an analog value while Wi-Fi is on (it belongs to ADC2)`, 'Use 32, 33, 34 or 35', n); } else say('adc', true, `${Name} can’t read a voltage`, `Use ${list(Object.values(b.pins).filter((x) => x.does.has('adc')).map((x) => x.n).slice(0, 6))}`, n); }
      if (p.inputOnly && OUTS.some((h) => how.has(h))) say('inputonly', true, `${Name} is only an input on the ${b.name}, it can’t switch anything`, `Use ${label(freeWith('pwm') || '23')} instead`, n);
      if (p.inputOnly && how.has('pull')) say('inputonly', true, `${Name} has no pull-up inside`, `Use ${label(freeWith('pwm') || '23')}, or add 10 kΩ from the pin to 3V3`, n, 'pull');
      if (p.analogOnly && (how.has('read') || how.has('pull'))) say('inputonly', true, `${Name} can only be read with analogRead`, 'Use A0 to A5 or a digital pin', n, 'digital');
      if (how.has('int') && !p.does.has('int')) say('int', true, `${Name} can’t start an interrupt on the ${b.name}`, `Use ${list(Object.values(b.pins).filter((x) => x.does.has('int')).map((x) => x.n).slice(0, 6))}`, n);
      if (b.cpu === 'avr' && b.key !== 'mega' && servoUsed && how.has('pwm') && ['9', '10'].includes(n)) say('timer', true, `The Servo library takes the PWM away from pins 9 and 10, so ${name} can’t dim`, `Use ${label(['3', '5', '6', '11'].find((x) => !uses.has(x)) || '6')} for it`, n);
      if (b.cpu === 'avr' && toneUsed && how.has('pwm') && (b.key === 'mega' ? ['9', '10'] : ['3', '11']).includes(n)) say('timer', false, `While tone() plays, PWM on ${name} stops`, `Use ${label(['5', '6', '9', '10'].find((x) => !uses.has(x)) || '6')} for it`, n);
      // Does the voltage at an input stand still when nobody touches anything?
      if (!n1 || shorted || !wired('board', n) || OUTS.some((h) => how.has(h))) continue;
      const mem = members(n1).filter((m) => m.part), soft = hands.slice(0, 2).map((inputs) => { const at = (m) => solve({ pins: { ...rest, [n]: m }, inputs, outs })?.volts(`board.${n}`) ?? 0; return at({ pull: true }) - at({ down: true }); });
      if ((how.has('read') || how.has('adc') || how.has('int')) && !how.has('pull') && !how.has('down') && Math.max(...soft) > b.volts * 0.65 && !mem.some((m) => ['ds18b20', 'keypad', 'mpu6050', 'rtc'].includes(m.part.type))) {
        const bt = mem.find((m) => m.part.type === 'button' || m.part.type === 'switch' || m.part.type === 'joystick');
        if (bt) { const far = bt.part.type === 'joystick' ? null : members(net(bt.part, bt.pin === '1' ? '2' : '1')), up = far && net(bt.part, bt.pin === '1' ? '2' : '1')?.kind === 'power'; say('floating', true, `${Name} hangs open while ${bt.id} is not pressed, so it reads HIGH and LOW at random`, up ? `Add 10 kΩ from ${name} to GND, or put the button between ${name} and GND and write pinMode(${n}, INPUT_PULLUP)` : `Write pinMode(${n}, INPUT_PULLUP). Pressed then reads LOW`, n); } else say('floating', true, `${Name} is read but hangs open: nothing gives it a voltage`, 'Connect it to an output of a sensor, or give it a pull-up or pull-down of 10 kΩ', n);
      }
      const keys = mem.filter((m) => m.part.type === 'button');
      if (how.has('read') && keys.length) { const v = hands.slice(0, 2).map((inputs) => solve({ pins: rest, inputs, outs })?.volts(`board.${n}`) ?? 0); if (Math.abs(v[0] - v[1]) < b.volts * 0.4 && !told.has(`floating:${n}`)) say('stuck', true, `${Name} reads ${v[0] > b.volts / 2 ? 'HIGH' : 'LOW'} whether ${keys[0].id} is pressed or not`, how.has('pull') ? `With INPUT_PULLUP the button goes between ${name} and GND` : 'Put the button between the pin and GND, with INPUT_PULLUP', n); }
      const sense = mem.filter((m) => ['ldr', 'thermistor', 'pot'].includes(m.part.type));
      if (how.has('adc') && sense.length) { const v = hands.map((inputs) => solve({ pins: rest, inputs, outs })?.volts(`board.${n}`) ?? 0); if (Math.max(...v) - Math.min(...v) < b.volts * 0.05) say('stuck', true, `The voltage at ${name} stays at ${volt(v[0])} whatever ${sense[0].id} does`, sense[0].part.type === 'pot' ? 'Put its two outer legs on 5V and GND and the middle one on the pin' : `${sense[0].id} needs a partner: 10 kΩ from ${name} to ${[net(sense[0].part, '1'), net(sense[0].part, '2')].some((x) => x?.kind === 'power') ? 'GND' : b.volts === 5 ? '5V' : '3V3'}`, n); }
    }
  }

  // ---------- I2C ----------
  if (b) {
    const bus = c.parts.filter((p) => p.lib.i2c && wired(p, 'SDA') && wired(p, 'SCL'));
    for (const p of bus) {
      const at = [board(net(p, 'SDA'))[0]?.pin, board(net(p, 'SCL'))[0]?.pin];
      if (!at[0] || !at[1]) continue;
      const want = b.anyI2c || b.key === 'pico' ? (sim?.i2c?.[0] !== undefined ? sim.i2c.map(String) : null) : [Object.values(b.pins).find((x) => x.does.has('sda')).n, Object.values(b.pins).find((x) => x.does.has('scl')).n];
      if (b.key === 'pico' ? !b.pins[at[0]].does.has('sda') || !b.pins[at[1]].does.has('scl') : !b.anyI2c && (at[0] !== want[0] || at[1] !== want[1])) say('i2c', true, `${p.id} hangs on ${label(at[0])} (SDA) and ${label(at[1])} (SCL), where the ${b.name} has no I2C${at[0] === want?.[1] && at[1] === want?.[0] ? ': the two are swapped' : ''}`, b.key === 'pico' ? 'Use GP4 for SDA and GP5 for SCL' : `SDA belongs on ${want[0]}, SCL on ${want[1]}`, p.id);
      else if (b.anyI2c && !sim?.i2c && (at[0] !== '21' || at[1] !== '22')) say('i2c', true, `${p.id} hangs on ${label(at[0])} and ${label(at[1])}, but the sketch uses the usual pins 21 (SDA) and 22 (SCL)`, `Write Wire.begin(${at[0]}, ${at[1]}) before the display starts, or use pins 21 and 22`, p.id);
      const twin = bus.find((q) => q !== p && q.address === p.address && net(q, 'SDA') === net(p, 'SDA') && c.parts.indexOf(q) > c.parts.indexOf(p));
      if (twin) { const free = { lcd: '0x26 (close the solder bridge A0 on its back)', lcd2004: '0x26 (close the solder bridge A0 on its back)', oled: '0x3D (the resistor on its back)', mpu6050: '0x69 (AD0 on 3.3 V)' }, x = free[twin.type] ? twin : p; say('address', true, `${p.id} and ${twin.id} have the same I2C address ${p.address.replace('X', 'x')}, so both answer at once`, `Give ${x.id} the address ${free[x.type] || 'of another type'} and use it in the sketch`, p.id, twin.id); }
      if (b.volts < 4 && p.lib.holds5 && net(p, 'VCC')?.volts > 4) say('level', false, `${p.id} pulls SDA and SCL up to 5 V; the ${b.name} is made for 3.3 V. It mostly works, but it is not healthy for the board`, 'Put a level shifter in between, or use an OLED display on 3V3', p.id);
    }
    for (const w of sim?.wanted || []) if (w.address) {
      const fit = c.parts.filter((p) => w.types.test(p.type));
      if (fit.length && !fit.some((p) => Number(p.address) === Number(w.address))) say('address', true, `The sketch looks for the display at ${w.address}, but ${fit[0].id} has ${fit[0].address}`, `Write ${fit[0].address} in the sketch`, fit[0].id);
      else if (!fit.length) say('address', true, `The sketch uses a display at ${w.address}, but there is none in the circuit`, 'Add the display as a part, or take it out of the sketch', w.address);
    }
    for (const p of c.parts.filter((x) => x.lib.wantsPull)) { const n = net(p, p.lib.wantsPull); if (n && !c.parts.some((r) => r.type === 'resistor' && [net(r, '1'), net(r, '2')].includes(n) && [net(r, '1'), net(r, '2')].some((x) => x?.kind === 'power'))) say('pull', true, `The data line of ${p.id} (${p.name}) has no pull-up, so it stays silent`, `Add 4.7 kΩ between ${p.id}.${p.lib.wantsPull} and ${p.id}.VCC`, p.id); }

    // ---------- the sketch by itself ----------
    if (!c.sketch) say('sketch', true, 'There is no sketch, so the board does nothing', 'Write the line “--- sketch” and the program below it', 'sketch');
    if (sim?.mend) say('sketch', true, `The sketch has a mistake${sim.line ? ` in its line ${sim.line}` : ''}: ${sim.mend.replace(/\.$/, '')}`, 'Mend it', 'mend');
    if (sim?.past) say('sketch', true, `In line ${sim.line} of the sketch ${sim.not}`, 'Keep the number below the length of the list', 'past');
    if (sim?.silent) say('sketch', true, 'The sketch prints to Serial without Serial.begin, so nothing arrives', 'Write Serial.begin(9600); in setup()', 'serial');
    if (sim?.tooBig) say('sketch', true, `In line ${sim.tooBig.line} of the sketch ${sim.tooBig.text} is more than an int holds on this board (32767), so the result is wrong`, `Write ${sim.tooBig.text.replace(/(\d+)$/, '$1UL')}`, 'big');
    if (sim?.noFloat) say('sketch', true, `Line ${sim.noFloat} of the sketch prints a decimal number with %f, which shows only “?” on an Arduino`, 'Use dtostrf(), or print the number with Serial.print(x, 1)', 'float');
    const presses = c.parts.some((p) => p.type === 'button') && /digitalRead|\.value\(\)/.test(c.sketch) && /\w+\s*=\s*(?:!|not )\s*\w+\s*;?|\w+\+\+|\+= *1\b/.test(c.sketch.replace(/for\s*\([^)]*\)/g, ''));
    if (presses && !/delay|millis|sleep|ticks_ms|Bounce|debounce/i.test(c.sketch)) say('bounce', false, 'The button is counted without a pause. Its contact bounces for some milliseconds, so one press counts several times', 'Take a change only once it has been stable for 30 ms, measured with millis()', 'bounce');
  }
  found.sort((x, y) => (y.grave ? 1 : 0) - (x.grave ? 1 : 0));
  return { findings: found, leds, supply };
}

module.exports = { check };
