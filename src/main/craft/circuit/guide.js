'use strict';
// What goes with the pictures of a circuit: the step by step instructions as one page to read or print, the list of parts to
// buy, what the sketch did when it was run here, and a chart of its pins over time.
//
//   told(circuit, sim, checked) => ['pin 13 goes on and off every second', …]      timing(circuit, sim) => Paint or null
//   shopping(circuit, plan) => [{ count, what, where }]     csv(rows)     page({ circuit, plan, title, … }) => html
const { Paint } = require('../shape/paint');
const { ohms, farads, rings, milli } = require('./library');
const LIBS = require('./libraries');

const esc = (s) => String(s).replace(/[&<>"]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]);
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const secs = (t) => (t < 1 ? `${Math.round(t * 1000)} ms` : `${Number(t.toFixed(t < 10 ? 2 : 1))} s`);
const pinName = (c, n) => (/^\d/.test(n) ? `pin ${n}` : n);

const kind = (p) => {
  switch (p.type) {
    case 'resistor': return `Resistor ${ohms(p.value)}, ¼ W (${rings(p.value).join(', ')})`;
    case 'capacitor': return `${p.polar ? 'Electrolytic capacitor' : 'Ceramic capacitor'} ${farads(p.value)}${p.polar ? ', 16 V or more' : ''}`;
    case 'led': return `LED 5 mm, ${p.color}`;
    case 'rgb': case '7segment': return `${p.lib.name}, common ${p.common}`;
    case 'pot': return `Potentiometer ${ohms(p.value)}`;
    case 'buzzer': return `Buzzer, ${p.kind}`;
    case 'battery': return `Battery or supply, ${Number(p.value.toFixed(1))} V`;
    case 'npn': return `${p.name || 'NPN'} transistor (NPN)`;
    case 'mosfet': return `${p.name || ''} MOSFET (N-channel, logic level)`.trim();
    case 'diode': return `Diode ${p.name}`;
    case 'neopixel': return `${p.lib.name}, ${p.count} LEDs`;
    default: return p.lib.name + (p.name && !p.lib.name.includes(p.name) ? ` (${p.name})` : '');
  }
};

function shopping(c, plan) {
  const rows = new Map();
  if (c.board) rows.set(c.board.name, { count: 1, what: `${c.board.name}, with USB cable`, where: 'board' });
  for (const p of c.parts) { const k = kind(p), r = rows.get(k); if (r) { r.count++; r.where += `, ${p.id}`; } else rows.set(k, { count: 1, what: k, where: p.id }); }
  const list = [...rows.values()], inside = plan.places.some((x) => !x.beside), rails = plan.wires.some((w) => /^[+-][tb]/.test(w.from) || /^[+-][tb]/.test(w.to));
  if (inside || rails) list.push({ count: 1, what: plan.board === 'half' ? 'Breadboard, half size (400 holes)' : 'Breadboard, full size (830 holes)', where: '' });
  const bare = /\./; // a module at its pins takes a wire with a socket, the breadboard and an Uno one with a pin
  const socket = (h) => bare.test(h) && !(h.startsWith('board.') && ['uno', 'mega'].includes(c.board?.key)) && !/^(?:motor|pump|battery|servo)$/.test(c.byId.get(h.split('.')[0].toLowerCase())?.type || '');
  const kinds = { 'Jumper wire, pin to pin': 0, 'Jumper wire, pin to socket': 0, 'Jumper wire, socket to socket': 0 };
  for (const w of plan.wires) kinds[Object.keys(kinds)[socket(w.from) + socket(w.to)]]++;
  for (const [what, count] of Object.entries(kinds)) if (count) list.push({ count, what, where: '' });
  return list;
}
const csv = (rows) => `\ufeffCount,Part,Name in the drawings\r\n${rows.map((r) => [r.count, r.what, r.where].map((v) => (/[",]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\r\n')}\r\n`;

/** The pins that really change or do something, with how. */
function busy(c, sim) {
  return Object.entries(sim?.pins || {}).filter(([n, l]) => l.length > 1 && (sim.uses.get(n) ? ['out', 'write', 'pwm', 'tone', 'dac'].some((k) => sim.uses.get(n).has(k)) : true));
}

function told(c, sim, { leds = {}, supply } = {}) {
  const out = [];
  if (!sim) return out;
  if (!sim.ok) { if (sim.not) out.push(`I couldn’t run the sketch here (${sim.not}), so its behaviour is not tested`); return out; }
  const wires = new Map(c.nets.flatMap((n) => n.pins.filter((p) => p.startsWith('board.')).map((p) => [p.slice(6), n.name])));
  for (const [n, l] of busy(c, sim).slice(0, 8)) {
    const name = `${pinName(c, n)}${wires.has(n) ? ` (${wires.get(n)})` : ''}`, tones = [...new Set(l.filter((x) => x[3] > 0).map((x) => Math.round(x[3])))], dim = [...new Set(l.map((x) => x[2]))].filter((d) => d > 0 && d < 1).length;
    if (tones.length) { out.push(`${name} plays ${tones.length > 4 ? `${tones.length} tones from ${Math.min(...tones)} to ${Math.max(...tones)} Hz` : tones.map((t) => `${t} Hz`).join(', ')}`); continue; }
    if (dim) { out.push(`${name} is dimmed between ${Math.round(Math.min(...l.map((x) => x[2])) * 100)} and ${Math.round(Math.max(...l.map((x) => x[2])) * 100)} %`); continue; }
    const ups = l.filter((x, i) => i && x[1] > l[i - 1][1]).map((x) => x[0]), gaps = ups.slice(1).map((t, i) => t - ups[i]), mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    if (gaps.length > 1 && Math.max(...gaps) - Math.min(...gaps) < Math.max(0.002, mean * 0.05)) { const up = l.findIndex((x, i) => i && x[1] > l[i - 1][1]), on = l[up + 1] ? l[up + 1][0] - l[up][0] : 0; out.push(mean < 0.02 ? `${name} pulses ${Math.round(1 / mean)} times a second` : `${name} goes on every ${secs(mean)}${on ? `, for ${on < 0.0005 ? `${Math.round(on * 1e6)} µs` : secs(on)}` : ''}`); } else if (ups.length) out.push(`${name} goes on ${ups.length === 1 ? (ups[0] < 0.01 ? 'at the start' : `after ${secs(ups[0])}`) : `${ups.length} times in ${secs(sim.seconds)}`}`);
  }
  for (const [id, l] of Object.entries(sim.servo || {})) if (l.length) { const a = l.map((x) => x[1]); out.push(`${id} turns ${Math.min(...a) === Math.max(...a) ? `to ${a[0]}°` : `between ${Math.min(...a)}° and ${Math.max(...a)}°`}`); }
  for (const [id, l] of Object.entries(sim.screens || {})) { const t = l.length && l[l.length - 1][1].split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 4).join(' / '); if (t) out.push(`${id} shows “${t}”`); }
  if (sim.serial?.length) { const lines = [...new Set(sim.serial.map((x) => x.text.trim()).filter(Boolean))]; if (lines.length) out.push(`${c.language === 'python' ? 'the shell in Thonny' : `the Serial Monitor${sim.baud ? ` (${sim.baud} baud)` : ''}`} shows “${lines.slice(0, 2).join('”, “')}”${lines.length > 2 ? ' and so on' : ''}`); }
  const lit = Object.entries(leds).filter(([, a]) => a > 0.0002);
  if (lit.length) out.push(`${lit.map(([id, a]) => `${id} gets ${milli(a)}`).slice(0, 6).join(', ')}`);
  if (supply > 0.001 && c.board) out.push(`the board has to supply up to ${milli(supply)}`);
  return out;
}

/** What the pins do over time, for up to six of them. */
function timing(c, sim) {
  if (!sim?.ok) return null;
  const list = busy(c, sim).filter(([, l]) => l.length < 4000).slice(0, 6), servos = Object.entries(sim.servo || {}).filter(([, l]) => l.length > 1).slice(0, 2);
  if (!list.length && !servos.length) return null;
  const W = 900, left = 130, row = 54, end = Math.max(0.01, sim.seconds), names = new Map(c.nets.flatMap((n) => n.pins.filter((p) => p.startsWith('board.')).map((p) => [p.slice(6), n.name]))), H = 34 + (list.length + servos.length) * row + 40, p = new Paint(W, H, { background: '#ffffff' }), X = (t) => left + (W - left - 24) * t / end;
  const step = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10].find((s) => end / s <= 12) || 10, bottom = 24 + (list.length + servos.length) * row;
  for (let t = 0; t <= end + 1e-9; t += step) { p.line(X(t), 16, X(t), bottom, { stroke: '#e3e7ec', width: 1 }); p.text(X(t), bottom + 18, `${Number(t.toFixed(3))}${t + step > end ? ' s' : ''}`, { size: 12, fill: '#66707d', anchor: 'middle' }); }
  const draw = (i, name, sub, points, color) => { const y = 22 + i * row; p.text(left - 12, y + 20, name, { size: 14, bold: true, fill: '#1c2430', anchor: 'end' }); if (sub) p.text(left - 12, y + 35, sub, { size: 11.5, fill: '#66707d', anchor: 'end' }); const line = []; points.forEach(([t, v], k) => { const yy = y + 36 - 28 * v; if (k) line.push([X(t), line[line.length - 1][1]]); line.push([X(t), yy]); }); line.push([X(end), line[line.length - 1][1]]); p.path([line], { stroke: color, width: 2 }); };
  const top = c.board?.volts || 5;
  list.forEach(([n, l], i) => { const dim = l.some((x) => x[2] > 0 && x[2] < 1 && !x[3]); draw(i, names.get(n) || pinName(c, n), `${pinName(c, n)}${dim ? ', PWM' : ''}`, l.map(([t, v, d, hz]) => [t, hz ? 1 : dim ? (d ?? 0) : Math.min(1, v / top)]), '#1f7a4d'); });
  servos.forEach(([id, l], i) => draw(list.length + i, id, '0 to 180°', l.map(([t, a]) => [t, a / 180]), '#2a6fdb'));
  return p;
}

const HOLE = (h) => { const r = /^([+-])([tb])(\d+)$/.exec(h); return r ? `the ${r[1] === '+' ? 'red + rail' : 'blue – rail'} at the ${r[2] === 't' ? 'top' : 'bottom'}, hole ${r[3]}` : h; };
/** How a part is put in, in words. */
function putIn(c, pl) {
  const p = c.byId.get(pl.part.toLowerCase()), h = pl.pins, b = (x) => `<b>${x}</b>`, one = kind(p).replace(/ \(.*/, '');
  switch (p.type) {
    case 'led': return `${one}: the long leg (+) in ${b(h.A)}, the short leg (–, flat side) in ${b(h.C)}.`;
    case 'resistor': return `Resistor ${ohms(p.value)} (${rings(p.value).join(', ')}): legs in ${b(h[1])} and ${b(h[2])}. Either way round.`;
    case 'capacitor': return p.polar ? `${one}: the long leg (+) in ${b(h['+'])}, the leg beside the stripe (–) in ${b(h['-'])}. The wrong way round it can burst.` : `${one}: legs in ${b(h['+'])} and ${b(h['-'])}. Either way round.`;
    case 'diode': return `${one}: the end with the ring in ${b(h.K)}, the other end in ${b(h.A)}.`;
    case 'button': return `Push button across the gap: its four legs in ${b(h['1'])}, ${b(h['1b'])}, ${b(h['2'])} and ${b(h['2b'])}.`;
    case 'buzzer': return `${one}: + (long leg) in ${b(h['+'])}, the other leg in ${b(h['-'])}.`;
    case 'npn': return `${p.name || 'Transistor'}: the flat side with the writing towards row a; its legs then stand as ${Object.entries(h).sort((x, y) => Number(x[1].slice(1)) - Number(y[1].slice(1))).map(([n, x]) => `${{ E: 'emitter', B: 'base', C: 'collector' }[n]} in ${b(x)}`).join(', ')}. Check this with the data sheet of yours, as makers differ.`;
    default: {
      const list = Object.entries(h).sort((x, y) => Number(x[1].slice(1)) - Number(y[1].slice(1)));
      if (p.lib.sits.as === 'dip') return `${p.name || p.lib.name} across the gap, ${p.type === '7segment' ? 'the decimal point towards row a' : 'the notch to the left'}: pin 1 (${p.lib.pins[0].n}) in ${b(h[p.lib.pins[0].n])}.`;
      return `${one}${['mosfet', 'tmp36', 'ds18b20', 'ir'].includes(p.type) ? ', its writing or bulge towards row a' : ''}: ${list.map(([n, x]) => `${n} in ${b(x)}`).join(', ')}.`;
    }
  }
}
const ENDS = (c, h) => { if (/^(?:[a-j]\d+|[+-][tb]\d+)$/.test(h)) return `<b>${HOLE(h)}</b>`; const i = h.indexOf('.'), id = h.slice(0, i), pin = h.slice(i + 1); return id === 'board' ? `<b>${esc(pin.replace(/^GND\.\d+$/, 'GND'))}</b> of the ${esc(c.board.name)}` : `<b>${esc(pin)}</b> of ${esc(id)}`; };

function page({ circuit: c, plan, title, board, scheme, chart, sim, checked, sketchFile, zip }) {
  const heads = [...(c.sketch || '').matchAll(/^\s*#\s*include\s*[<"]([\w./]+)[>"]/gm)].map((m) => m[1]), libs = [...new Set(Object.values(LIBS).filter((l) => l?.get && heads.includes(l.head) && l.get !== 'Servo').map((l) => l.get))], inside = plan.places.filter((p) => !p.beside), py = c.language === 'python';
  const power = plan.wires.filter((w) => ['black', 'red', 'orange'].includes(w.color)), signals = plan.wires.filter((w) => !power.includes(w)), wire = (w) => `<li><label><input type="checkbox"><i style="background:${{ white: '#f4f4f2', yellow: '#f2b90f', lime: '#9ac11b' }[w.color] || w.color}"></i>${w.color[0].toUpperCase()}${w.color.slice(1)}: ${ENDS(c, w.from)} to ${ENDS(c, w.to)} <span>${esc(w.net)}</span></label></li>`;
  const tick = (s) => `<li><label><input type="checkbox">${s}</label></li>`, lines = told(c, sim, checked), battery = c.parts.filter((p) => p.type === 'battery');
  const upload = !c.board ? `<li>Connect the battery last and watch: if something gets hot or smells, take it off at once.</li>` : py ? `<li>Hold BOOTSEL while you plug in the board and copy MicroPython for the ${esc(c.board.name)} onto it, from micropython.org. This is needed only once.</li><li>Open <b>${esc(sketchFile)}</b> in Thonny and save it on the board as main.py, then start it.</li>` : `<li>Open <b>${esc(sketchFile)}</b> in the Arduino IDE. It asks to put the file into a folder of its own; say OK.</li>${libs.length ? `<li>Install ${libs.map((l) => `<b>${esc(l)}</b>`).join(', ')} under Tools, Manage Libraries, with everything it asks for.</li>` : ''}<li>Choose <b>${esc(c.board.key === 'esp32' ? 'ESP32 Dev Module' : c.board.name)}</b> under Tools, Board, and the port, then press Upload.${c.board.key === 'nano' ? ' If a cheap Nano refuses, choose “ATmega328P (Old Bootloader)”.' : ''}</li>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
body{font:16px/1.55 "Segoe UI",system-ui,sans-serif;color:#1c2430;max-width:1000px;margin:0 auto;padding:28px 24px 60px;background:#fff}
h1{font-size:30px;margin:0 0 4px}h2{font-size:20px;margin:34px 0 8px;border-bottom:2px solid #e3e7ec;padding-bottom:4px}p{margin:6px 0}
svg{width:100%;height:auto;max-height:1100px;display:block}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:5px 10px 5px 0;border-bottom:1px solid #e9ecf0}td:first-child{width:3em}
ol,ul{padding-left:1.4em}li{margin:5px 0}ul.do{list-style:none;padding:0}ul.do input{margin:0 10px 0 0}ul.do i{display:inline-block;width:26px;height:8px;border-radius:4px;border:1px solid #0004;margin-right:8px;vertical-align:middle}ul.do span,.soft{color:#66707d;font-size:14px}
.care{background:#fff6e5;border-left:4px solid #e39b1f;padding:8px 14px;margin:12px 0}pre{background:#f5f7f9;padding:14px;overflow:auto;font:13.5px/1.45 Consolas,monospace;border-radius:6px}
@media print{h2{break-after:avoid}li,svg{break-inside:avoid}pre{white-space:pre-wrap}}
</style></head><body>
<h1>${esc(title)}</h1>
<p class="soft">${c.board ? esc(c.board.name) : 'Without a board'}, ${many(c.parts.length, 'part')}, ${many(plan.wires.length, 'wire')}</p>
${c.notes.map((n) => `<p>${esc(n)}</p>`).join('\n')}
<h2>1. What you need</h2>
<table><tr><th></th><th>Part</th><th>In the drawings</th></tr>${shopping(c, plan).map((r) => `<tr><td>${r.count}</td><td>${esc(r.what)}</td><td>${esc(r.where)}</td></tr>`).join('')}</table>
<h2>2. Put it together</h2>
<p class="care"><b>Leave USB${battery.length ? ' and the battery' : ''} unplugged until everything is in place.</b> Hole <b>e12</b> means row e, column 12. The five holes of a column above the gap are joined inside the board, and so are the five below it.</p>
${board}
${inside.length ? `<h3>The parts</h3><ul class="do">${inside.map((p) => tick(`${esc(p.part)}: ${putIn(c, p)}`)).join('')}</ul>` : ''}
${signals.length ? `<h3>The wires for signals</h3><ul class="do">${signals.map(wire).join('')}</ul>` : ''}
<h3>Ground and power</h3><ul class="do">${power.filter((w) => w.color === 'black').map(wire).join('')}${power.filter((w) => w.color !== 'black').map(wire).join('')}</ul>
<h2>3. The circuit diagram</h2>
${scheme}
<h2>4. Before you switch on</h2>
<ul class="do">${tick('No bare legs touch each other.')}${tick('Red + and black – are nowhere joined directly.')}${c.parts.some((p) => ['led', 'diode', 'npn', 'mosfet'].includes(p.type) || p.polar) ? tick('Everything with a + or a flat side is the right way round.') : ''}${battery.length && c.board ? tick('The minus of the battery and GND of the board are joined, as drawn.') : ''}</ul>
<h2>5. ${c.board ? 'Upload the program' : 'Switch on'}</h2>
<ol>${upload}</ol>
${lines.length ? `<h2>6. What should happen</h2>${sim?.ok ? '<p class="soft">This is what the program did when I ran it with a simulated circuit. Real sensors will show other values.</p>' : ''}<ul>${lines.map((l) => `<li>${esc(l[0].toUpperCase() + l.slice(1))}.</li>`).join('')}</ul>${chart || ''}` : ''}
${checked?.findings?.length ? `<h2>Worth knowing</h2><ul>${checked.findings.map((f) => `<li>${esc(f.what.replace(/\.$/, ''))}. ${esc(f.fix.replace(/\.$/, ''))}.</li>`).join('')}</ul>` : ''}
${zip ? `<h2>Try it without parts</h2><p>${esc(zip)}</p>` : ''}
${c.sketch ? `<h2>The program</h2><pre>${esc(c.sketch.trim())}</pre>` : ''}
</body></html>
`;
}

module.exports = { told, timing, shopping, csv, page, kind };
