'use strict';
// What flows and which voltages there are while the pins stand still: modified nodal analysis, with LEDs, diodes and transistors
// solved by Newton's method. Chips and modules are described by what they do, not by what is inside.
//
//   const e = new Electric(circuit);
//   e.solve({ pins: { 13: { drive: 5 }, 2: { pull: true } }, inputs: { b1: { pressed: true }, pot1: { at: 0.5 } }, outs: { 'us1.ECHO': 5 } })
//     => { volts(ref) => V or null, part: { led1: { a, v } }, pin: { 13: a }, source: { '5V': a }, bad }
//   A current that comes out of a pin is positive.
const { LEDS, NPN, FET } = require('./library');

const VT = 0.02585;
const GMIN = 1e-10;

/** A diode that lets `at` amperes through at `v` volts, and is as steep as real ones are. */
const junction = (v, at, slope) => ({ is: at / (Math.exp(v / slope) - 1), slope });
const LED = (color) => ({ ...junction(LEDS[color][0] - 0.06, 0.02, 0.055), ohm: 3 });
const DIODE = { 1: junction(0.75, 0.1, 0.045), '1N5819': junction(0.3, 0.1, 0.028) };

class Electric {
  constructor(c) {
    this.c = c;
    // One node for each net; the ground of the board is the one all voltages are measured against.
    const zero = c.nets.find((n) => n.kind === 'gnd' && !n.apart) || c.nets.find((n) => n.kind === 'gnd');
    this.node = new Map();
    let n = 0;
    for (const net of c.nets) this.node.set(net, net === zero ? -1 : n++);
    this.size = n;
    this.known = new Map();
  }

  at(ref) { const net = this.c.netOf.get(ref); return net ? this.node.get(net) : undefined; }

  /** All parts as resistors, sources, junctions and transistors for one state. */
  elements(state, outs) {
    const list = [], { c } = this, b = c.board, inputs = state.inputs || {};
    const at = (p, pin) => this.at(`${p.id}.${pin}`);
    const add = (kind, a, b2, more) => { if (a !== undefined && b2 !== undefined && a !== b2) list.push({ kind, a, b: b2, ...more }); };
    const R = (p, a, z, ohm, more = {}) => add('r', at(p, a), at(p, z), { ohm: Math.max(ohm, 0.01), of: p.id, ...more });
    const out = (ref, volts, ohm, of) => add('v', this.at(ref), -1, { volts, ohm, of });
    if (b) {
      for (const [n, volts] of Object.entries(b.rails)) if (!(n === 'VIN' || n === 'VSYS') || !this.fed(n)) { if (n !== 'VIN') out(`board.${n}`, volts, 0.05, `rail:${n}`); }
      for (const [n, s] of Object.entries(state.pins || {})) {
        if (s.drive !== undefined && s.drive !== null) out(`board.${n}`, s.drive, b.ohm, `pin:${n}`);
        else if (s.pull) out(`board.${n}`, b.volts, b.pull, `pull:${n}`);
        else if (s.down) out(`board.${n}`, 0, b.pull, `pull:${n}`);
      }
    }
    for (const p of c.parts) {
      const s = inputs[p.id] || {}, vcc = ['VCC', 'V+'].find((x) => p.lib.pins.some((y) => y.n === x)), supply = vcc && this.c.netOf.get(`${p.id}.${vcc}`)?.volts;
      switch (p.type) {
        case 'resistor': R(p, '1', '2', p.value); break;
        case 'led': add('d', at(p, 'A'), at(p, 'C'), { ...LED(p.color), of: p.id }); break;
        case 'rgb': for (const [n, col] of [['R', 'red'], ['G', 'pure-green'], ['B', 'blue']]) p.common === 'anode' ? add('d', at(p, 'COM'), at(p, n), { ...LED(col), of: p.id, sub: n }) : add('d', at(p, n), at(p, 'COM'), { ...LED(col), of: p.id, sub: n }); break;
        case '7segment': for (const n of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP']) { const com = at(p, 'COM') ?? at(p, 'COM2'); p.common === 'anode' ? add('d', com, at(p, n), { ...LED('red'), of: p.id, sub: n }) : add('d', at(p, n), com, { ...LED('red'), of: p.id, sub: n }); } add('r', at(p, 'COM'), at(p, 'COM2'), { ohm: 0.01, of: p.id }); break;
        case 'pot': { const x = Math.min(1, Math.max(0, s.at ?? 0.5)); R(p, '1', 'W', x * p.value + 1); R(p, 'W', '3', (1 - x) * p.value + 1); break; }
        case 'button': if (s.pressed) R(p, '1', '2', 0.05, { contact: true }); break;
        case 'switch': R(p, '2', s.right ? '3' : '1', 0.05, { contact: true }); break;
        case 'diode': add('d', at(p, 'A'), at(p, 'K'), { ...(DIODE[p.name] || DIODE[1]), ohm: 0.05, of: p.id }); break;
        case 'npn': { const dar = p.name === 'TIP120'; list.push({ kind: 'q', b: at(p, 'B'), c: at(p, 'C'), e: at(p, 'E'), beta: NPN[p.name]?.[1] || 100, is: dar ? 1e-13 : 1e-14, vt: dar ? VT * 2 : VT, of: p.id }); break; }
        case 'mosfet': list.push({ kind: 'm', g: at(p, 'G'), a: at(p, 'D'), b: at(p, 'S'), fet: FET[p.name] || FET.IRLZ44N, of: p.id }); break;
        case 'ldr': R(p, '1', '2', s.ohm ?? 10e3 * (10 / Math.max(0.1, s.light ?? 30)) ** 0.7); break; // GL5528: 10 k at 10 lux
        case 'thermistor': { const t = (s.degrees ?? 24) + 273.15; R(p, '1', '2', 10e3 * Math.exp(3950 * (1 / t - 1 / 298.15))); break; }
        case 'buzzer': R(p, '+', '-', p.kind === 'active' ? 260 : 20e3); break;
        case 'motor': case 'pump': R(p, '1', '2', p.lib.ohm); break;
        case 'relaycoil': R(p, 'COIL1', 'COIL2', p.lib.ohm); outs[`${p.id}.on`] ? R(p, 'COM', 'NO', 0.1) : R(p, 'COM', 'NC', 0.1); break;
        case 'battery': add('v', at(p, '+'), at(p, '-'), { volts: p.value, ohm: p.value === 9 ? 1.5 : 0.3, of: `battery:${p.id}` }); break;
        case 'keypad': if (s.key) R(p, s.key[0], s.key[1], 100); break;
        case 'lcdpins': add('d', at(p, 'A'), at(p, 'K'), { ...junction(3.1, 0.02, 0.06), ohm: 80, of: p.id }); break;
        case 'relay': outs[`${p.id}.on`] ? R(p, 'COM', 'NO', 0.1) : R(p, 'COM', 'NC', 0.1); break;
        case 'encoder': for (const n of ['CLK', 'DT', 'SW']) if (supply) out(`${p.id}.${n}`, supply, 10e3, p.id); break;
        default:
      }
      if (p.lib.pullup && supply) out(`${p.id}.DATA`, supply, 10e3, p.id);
      if (p.lib.mA && vcc && !['relay', 'l293d', 'l298n'].includes(p.type)) R(p, vcc, 'GND', (supply || 5) / (this.load(p, state) / 1000), { load: true });
      if (p.type === 'relay') R(p, 'VCC', 'GND', (supply || 5) / ((outs[`${p.id}.on`] ? 75 : 5) / 1000), { load: true });
      if (p.type === 'l293d') R(p, 'VCC', 'GND1', 210, { load: true });
    }
    for (const [ref, o] of Object.entries(outs)) if (o && typeof o === 'object') out(ref, o.volts, o.ohm, `out:${ref}`);
    return list;
  }

  /** Whether something else than the board gives the voltage of this pin. */
  fed(n) { const net = this.c.netOf.get(`board.${n}`); return !!net && net.pins.some((p) => /\.\+$/.test(p) && this.c.byId.get(p.split('.')[0].toLowerCase())?.lib.source); }

  load(p, state) {
    if (p.type === 'neopixel') return 1 + (state.inputs?.[p.id]?.mA ?? p.count * 20);
    return p.lib.mA;
  }

  /** What chips and modules put out, seen from the voltages at their other pins. */
  behave(volts, state) {
    const outs = {}, v = (p, n) => volts(`${p.id}.${n}`), given = state.outs || {};
    for (const p of this.c.parts) {
      const high = (n, open = false) => { const x = v(p, n); return x === null ? open : x > 2; };
      const vcc = v(p, 'VCC');
      if (p.type === 'relay') outs[`${p.id}.on`] = vcc > 3 && v(p, 'IN') !== null && (high('IN') !== /low/i.test(JSON.stringify(p.options) + (p.options.active || '')));
      if (p.type === 'relaycoil') { const a = v(p, 'COIL1'), z = v(p, 'COIL2'); outs[`${p.id}.on`] = a !== null && z !== null && Math.abs(a - z) > 3.4; }
      const l293 = p.type === 'l293d', l298 = p.type === 'l298n', vs = l293 ? v(p, 'VS') : l298 ? v(p, '12V') : null;
      if ((l293 && vcc > 4 && vs > 4) || (l298 && vs > 4)) for (const [en, i, o] of l293 ? [['EN1', 'IN1', 'OUT1'], ['EN1', 'IN2', 'OUT2'], ['EN2', 'IN3', 'OUT3'], ['EN2', 'IN4', 'OUT4']] : [['ENA', 'IN1', 'OUT1'], ['ENA', 'IN2', 'OUT2'], ['ENB', 'IN3', 'OUT3'], ['ENB', 'IN4', 'OUT4']]) {
        if (high(en, l298) && v(p, i) !== null) outs[`${p.id}.${o}`] = high(i) ? { volts: vs - (l293 ? 1.4 : 1.6), ohm: 1 } : { volts: l293 ? 1.0 : 0.8, ohm: 1 };
      }
      if (vcc > 2) {
        if (p.type === 'tmp36') { const t = state.inputs?.[p.id]?.degrees ?? 24; outs[`${p.id}.OUT`] = { volts: p.name === 'LM35' ? t / 100 : 0.5 + t / 100, ohm: 50 }; }
        if (p.type === 'pir') outs[`${p.id}.OUT`] = { volts: state.inputs?.[p.id]?.motion ? 3.3 : 0, ohm: 1000 };
        if (p.type === 'sonar') outs[`${p.id}.ECHO`] = { volts: given[`${p.id}.ECHO`] ?? 0, ohm: 50 };
        if (p.type === 'ir') outs[`${p.id}.OUT`] = { volts: vcc, ohm: 30e3 };
        if (p.type === 'soil') { outs[`${p.id}.AO`] = { volts: vcc * (state.inputs?.[p.id]?.at ?? 0.5), ohm: 1000 }; outs[`${p.id}.DO`] = { volts: (state.inputs?.[p.id]?.at ?? 0.5) > 0.5 ? vcc : 0, ohm: 1000 }; }
        if (p.type === 'joystick') { outs[`${p.id}.VRX`] = { volts: vcc * (state.inputs?.[p.id]?.x ?? 0.5), ohm: 2500 }; outs[`${p.id}.VRY`] = { volts: vcc * (state.inputs?.[p.id]?.y ?? 0.5), ohm: 2500 }; if (state.inputs?.[p.id]?.pressed) outs[`${p.id}.SW`] = { volts: 0, ohm: 1 }; }
        if (p.type === '74hc595') { const bits = given[p.id] || 0; if (!high('OE')) for (let i = 0; i < 8; i++) outs[`${p.id}.Q${i}`] = { volts: bits >> i & 1 ? vcc : 0, ohm: 50 }; }
      }
    }
    return outs;
  }

  solve(state = {}) {
    const key = JSON.stringify(state);
    if (this.known.has(key)) return this.known.get(key);
    let outs = {}, r = null, was = '';
    for (let turn = 0; turn < 8; turn++) { // chips answer to voltages, which answer to chips
      r = this.once(this.elements(state, outs), r?.x);
      const next = this.behave(r.volts, state), now = JSON.stringify(next, (k, x) => (typeof x === 'number' ? Number(x.toFixed(2)) : x));
      if (now === was) break;
      was = now; outs = next;
    }
    r.outs = outs;
    if (this.known.size > 4000) this.known.clear();
    this.known.set(key, r);
    return r;
  }

  once(list, start) {
    const n = this.size;
    let x = start && start.length === n ? Float64Array.from(start) : new Float64Array(n), bad = true;
    const V = (i) => (i === undefined ? 0 : i < 0 ? 0 : x[i]);
    for (const e of list) { if (e.kind === 'd') { e.v = 0; } if (e.kind === 'q') { e.vbe = 0; e.vbc = 0; } if (e.kind === 'm') e.r = 1e9; }
    const limit = (now, old, slope, is) => { // a junction may only step a little, or the exponential runs away
      const crit = slope * Math.log(slope / (Math.SQRT2 * is));
      if (now <= crit || Math.abs(now - old) <= 2 * slope) return now;
      return old > 0 ? (1 + (now - old) / slope > 0 ? old + slope * Math.log(1 + (now - old) / slope) : crit) : slope * Math.log(Math.max(now, slope) / slope);
    };
    for (let round = 0; round < 300; round++) {
      const A = Array.from({ length: n }, () => new Float64Array(n + 1));
      for (let i = 0; i < n; i++) A[i][i] = GMIN;
      const G = (a, b, g) => { if (a >= 0) A[a][a] += g; if (b >= 0) A[b][b] += g; if (a >= 0 && b >= 0) { A[a][b] -= g; A[b][a] -= g; } };
      const I = (from, to, i) => { if (from >= 0) A[from][n] -= i; if (to >= 0) A[to][n] += i; }; // i flows inside the part from `from` to `to`
      const G4 = (a, b, cp, cm, g) => { for (const [row, s] of [[a, 1], [b, -1]]) if (row >= 0) { if (cp >= 0) A[row][cp] += s * g; if (cm >= 0) A[row][cm] -= s * g; } };
      let calm = true;
      for (const e of list) {
        if (e.kind === 'r') G(e.a, e.b, 1 / e.ohm);
        else if (e.kind === 'v') { G(e.a, e.b, 1 / e.ohm); I(e.b, e.a, e.volts / e.ohm); }
        else if (e.kind === 'd') {
          // The small resistance of the junction is taken into its voltage: v = junction + i · ohm, solved by itself.
          let v = V(e.a) - V(e.b);
          v = limit(v, e.v, e.slope, e.is);
          if (Math.abs(v - e.v) > 1e-6) calm = false;
          e.v = v;
          const [i, g] = through(e, v);
          e.i = i;
          G(e.a, e.b, g + 1e-12);
          I(e.a, e.b, i - g * v);
        } else if (e.kind === 'q') {
          if (e.b === undefined || e.e === undefined || e.c === undefined) continue;
          const vbe = limit(V(e.b) - V(e.e), e.vbe, e.vt, e.is), vbc = limit(V(e.b) - V(e.c), e.vbc, e.vt, e.is);
          if (Math.abs(vbe - e.vbe) > 1e-6 || Math.abs(vbc - e.vbc) > 1e-6) calm = false;
          Object.assign(e, { vbe, vbc });
          const br = 4, f = e.is * (Math.exp(Math.min(80, vbe / e.vt)) - 1), r = e.is * (Math.exp(Math.min(80, vbc / e.vt)) - 1), gf = (f + e.is) / e.vt + 1e-12, gr = (r + e.is) / e.vt + 1e-12;
          e.ib = f / e.beta + r / br;
          e.ic = f - r - r / br;
          G(e.b, e.e, gf / e.beta); I(e.b, e.e, f / e.beta - gf / e.beta * vbe);
          G(e.b, e.c, gr / br); I(e.b, e.c, r / br - gr / br * vbc);
          G4(e.c, e.e, e.b, e.e, gf); G4(e.c, e.e, e.b, e.c, -gr); I(e.c, e.e, f - r - gf * vbe + gr * vbc);
        } else if (e.kind === 'm') {
          if (e.a === undefined || e.b === undefined) continue;
          const vgs = e.g === undefined ? 0 : V(e.g) - V(e.b), [vth, full] = e.fet, on = vgs <= vth ? 0 : Math.min(1, (vgs - vth) / (full - vth)), ohm = on <= 0 ? 1e8 : 0.05 / on ** 3 + (on < 1 ? (1 - on) * 8 : 0);
          if (Math.abs(Math.log(ohm / e.r)) > 1e-4) calm = false;
          e.r = Math.exp((Math.log(e.r) + Math.log(ohm)) / 2);
          if (Math.abs(Math.log(ohm / e.r)) < 1e-3) e.r = ohm;
          e.on = on;
          G(e.a, e.b, 1 / e.r);
          G(e.a, e.b, 1e-9);
        }
      }
      const next = gauss(A, n);
      let step = 0;
      for (let i = 0; i < n; i++) step = Math.max(step, Math.abs(next[i] - x[i]));
      x = next;
      if (calm && step < 1e-6) { bad = false; break; }
    }
    const { netOf } = this.c, part = {}, pin = {}, source = {}, node = this.node;
    const touched = new Set(list.flatMap((e) => [e.a, e.b, e.c, e.e, e.g]).filter((i) => i !== undefined));
    for (const e of list) {
      const v = V(e.a) - V(e.b);
      if (e.kind === 'v') { const a = (e.volts - v) / e.ohm; if (/^pin:|^pull:/.test(e.of)) pin[e.of.slice(e.of.indexOf(':') + 1)] = a; else source[e.of] = a; } else if (e.kind === 'q') part[e.of] = { a: e.ic || 0, base: e.ib || 0, v: V(e.c) - V(e.e) };
      else if (e.kind === 'm') part[e.of] = { a: v / e.r, on: e.on || 0, v };
      else { const a = e.kind === 'r' ? v / e.ohm : e.i || 0, id = e.sub ? `${e.of}.${e.sub}` : e.of; if (id && (!part[id] || Math.abs(a) > Math.abs(part[id].a))) part[id] = { a, v }; }
    }
    return { x, bad, part, pin, source, volts: (ref) => { const net = netOf.get(ref); if (!net) return null; const i = node.get(net); return i < 0 ? 0 : touched.has(i) ? x[i] : null; } };
  }
}

/** Current and slope of a junction with a small resistance in line. */
function through(e, v) {
  let i = e.i > 0 ? e.i : 0;
  const { is, slope, ohm = 0 } = e;
  if (v <= 0.2 * slope) { const x = Math.exp(Math.max(-60, v / slope)); return [is * (x - 1), is * x / slope]; }
  // By bisection on the current: always finds it, which matters more here than speed.
  let lo = 0, hi = Math.min(is * Math.exp(Math.min(200, v / slope)), ohm ? v / ohm : Infinity);
  for (let k = 0; k < 60 && hi - lo > 1e-12 * hi; k++) { i = (lo + hi) / 2; slope * Math.log(i / is + 1) + i * ohm > v ? (hi = i) : (lo = i); }
  i = (lo + hi) / 2;
  return [i, 1 / (slope / (i + is) + ohm)];
}

function gauss(A, n) {
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    if (p !== i) [A[i], A[p]] = [A[p], A[i]];
    const row = A[i], d = row[i];
    if (Math.abs(d) < 1e-18) continue;
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / d; if (f) { const o = A[r]; for (let k = i; k <= n; k++) o[k] -= f * row[k]; } }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = Math.abs(A[i][i]) < 1e-18 ? 0 : s / A[i][i]; }
  return x;
}

module.exports = { Electric };
