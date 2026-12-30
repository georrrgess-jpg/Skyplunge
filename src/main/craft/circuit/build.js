'use strict';
// From the source of a circuit to its files: read, run, checked, laid out on the breadboard, drawn and described. It runs in a
// thread of its own (see ../tools/circuit.js), as running the sketch and drawing take a moment in which nothing may stand still.
//
//   build({ source, title }) => { files: [{ name, what, data }], pictures: [names], facts, notes, found }
const { isMainThread, parentPort, workerData } = require('worker_threads');
const { parse } = require('./parse');
const { simulate } = require('./simulate');
const { check } = require('./check');
const breadboard = require('./breadboard');
const { draw } = require('./draw-board');
const schematic = require('./schematic');
const guide = require('./guide');
const { wokwi } = require('./wokwi');
const { milli } = require('./library');
const { zip } = require('../shape/files');

const WIDE = 1500; // pixels; enough to read every pin when enlarged
const clean = (s) => String(s).replace(/[<>:"/\\|?*\x00-\x1f.]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48).trim();

function build({ source, title = '' }) {
  const c = parse(source), sim = c.board && c.sketch ? simulate(c) : null, checked = check(c, sim), name = clean(title || c.title) || 'Circuit';
  const plan = breadboard.plan(c), lay = schematic.layout(c), wrong = [...breadboard.verify(c, plan), ...schematic.verify(c, lay).filter((w) => !/ lies on /.test(w))];
  // The drawings are read back and compared with the circuit; a wrong one must never reach a workbench.
  if (wrong.length) throw new Error(`The drawing does not agree with the circuit: ${wrong[0]}`);
  const screens = Object.fromEntries(Object.entries(sim?.screens || {}).filter(([, l]) => l.length).map(([id, l]) => [id, l[l.length - 1][1]]));
  const board = draw(c, plan, { title: name, screens }), scheme = schematic.draw(c, { title: name, plan: lay }), chart = guide.timing(c, sim);
  const png = (p) => { const [, w] = /width="([\d.]+)"/.exec(p.svg()) || [0, 1000]; return p.png(Math.min(2, Math.max(0.55, WIDE / Number(w)))); };
  const python = c.language === 'python', id = name.replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '') || 'circuit', sketchFile = c.sketch ? (python ? `${id}.py` : `${/^\d/.test(id) ? `Sketch_${id}` : id}.ino`) : '';
  const web = c.sketch ? wokwi(c, { colors: plan.colors }) : null, gone = web?.left || [], active = gone.filter((x) => ['npn', 'mosfet', 'l293d', 'l298n', 'relaycoil', 'stepper', 'ldr', 'thermistor', 'tmp36'].includes(c.byId.get(x.toLowerCase()).type));
  const zipText = web ? `The file “${name} for Wokwi.zip” holds the same circuit for the free simulator wokwi.com: start a new project for the ${c.board.name} there and put in the text of diagram.json and of the program${web.files['libraries.txt'] ? ' and of libraries.txt' : ''}.${gone.length ? ` Wokwi does not have ${gone.join(', ')}, so ${gone.length === 1 ? 'it is' : 'they are'} left out there.` : ''}` : '';
  const html = guide.page({ circuit: c, plan, title: name, board: board.svg(), scheme: scheme.svg(), chart: chart?.svg(), sim, checked, sketchFile, zip: zipText });
  const files = [
    { name: `${name} - wiring.html`, what: 'step by step instructions with both drawings', data: html },
    { name: `${name} - breadboard.png`, what: 'breadboard picture', data: png(board) },
    { name: `${name} - circuit diagram.png`, what: 'circuit diagram', data: png(scheme) },
    ...(c.sketch ? [{ name: sketchFile, what: python ? 'program in MicroPython' : 'Arduino sketch', data: `${c.sketch.trim()}\n` }] : []),
    { name: `${name} - parts.csv`, what: 'parts to buy', data: guide.csv(guide.shopping(c, plan)) },
    ...(web ? [{ name: `${name} for Wokwi.zip`, what: 'project for the simulator wokwi.com', data: zip(web.files) }] : []),
    { name: `${name} - breadboard.svg`, what: 'breadboard picture to enlarge', data: board.svg() },
    { name: `${name} - circuit diagram.svg`, what: 'circuit diagram to enlarge', data: scheme.svg() },
  ];
  const told = guide.told(c, sim, checked), grave = checked.findings.filter((f) => f.grave), notes = grave.slice(0, 3).map((f) => `Careful: ${f.what.replace(/\.$/, '')}. ${f.fix.replace(/\.$/, '')}.`);
  if (sim && !sim.ok && sim.not) notes.push(`The program was not tested: ${sim.not}.`);
  if (sim?.cutShort) notes.push(`Only the first ${Number(sim.seconds.toFixed(1))} s of the program were run${sim.missed.length ? `, so this was not tried: ${sim.missed.slice(0, 5).join(', ')}` : ''}.`);
  if (active.length) notes.push(`Only the file for Wokwi leaves out ${active.join(', ')}, which Wokwi doesn’t have; everything else is complete.`);
  const facts = {
    board: c.board?.name || 'none', parts: c.parts.length, wires: `${plan.wires.length} on a ${plan.board} breadboard`,
    ...(sim?.ok ? { 'program run': `${Number(sim.seconds.toFixed(1))} s without a mistake` } : {}),
    ...(told.length && sim?.ok ? { seen: told.join('; ') } : {}), ...(checked.supply > 0.001 && !sim?.ok ? { current: milli(checked.supply) } : {}),
  };
  return { files, pictures: files.filter((f) => f.name.endsWith('.png')).map((f) => f.name), facts, notes, found: checked.findings.map(({ what, fix, grave: g }) => ({ what, fix, grave: g })) };
}

if (!isMainThread && workerData?.circuit) {
  try { parentPort.postMessage({ made: build(workerData.circuit) }); } catch (e) { parentPort.postMessage({ error: e.message, mend: !!e.mend, stack: e.stack }); }
}

module.exports = { build };
