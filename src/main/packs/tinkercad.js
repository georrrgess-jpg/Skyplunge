'use strict';
// Tinkercad Circuits is one drawn picture, so no hole and no pin can be pressed by its name. The model tells where it sees
// two or three holes, and gets the pixels of all others, worked out on this PC by ../craft/tinkercad.
const { late } = require('../late');
const { locate, shift } = require('../craft/tinkercad/canvas');
const { route } = late(() => require('../craft/tinkercad/wires'));
const circuits = late(() => require('../craft/tinkercad/circuit'));
const solids = late(() => require('../craft/tinkercad/solids'));
const { hole, BOARDS } = require('../craft/tinkercad/boards');

const HOW = 'holes a1=X,Y j1=X,Y a30=X,Y: a12 +t3 uno.13 a5>uno.8';
const KIND = /^(small|mini|full)\b\s*/i;
const MOST = 70; // steps that are still worth doing one by one
const LONG = 6000; // letters of a sketch
const known = new WeakMap(); // agent => what was seen last, for as long as the view stays

/** "a1=412,310 a30=980,310: a12 c5>uno.13 512,300>a12" */
function parse(rest) {
  let text = rest.trim().replace(/\\n/g, ' ');
  const kind = KIND.exec(text)?.[1].toLowerCase();
  text = text.replace(KIND, '');
  const cut = text.indexOf(':'), left = cut < 0 ? (/=/.test(text) ? text : '') : text.slice(0, cut), right = cut < 0 ? (left ? '' : text) : text.slice(cut + 1), seen = [], want = [], wires = [], legs = [];
  const rest1 = left.replace(/([^\s=,;]+)\s*=\s*\(?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)?[,;]?/g, (_, n, x, y) => (seen.push([n, Number(x), Number(y)]), ' ')).trim();
  if (rest1) throw new Error(`“${rest1.slice(0, 40)}” is no hole with its place; write it like: ${HOW}`);
  for (const w of right.replace(/\s*(?:->|→|>)\s*/g, '>').split(/[\s;|]+/).map((s) => s.replace(/,$/, '')).filter(Boolean)) {
    const [from, to, more] = w.split('>'), at = /^\(?(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\)?$/.exec(from);
    if (more !== undefined || to === '' || from === '') throw new Error(`“${w}” is not clear; write it like: ${HOW}`);
    if (at && to) legs.push({ leg: [Number(at[1]), Number(at[2])], to });
    else if (at) throw new Error(`“${w}” is a place on the screen already: name a hole, or write ${w}>a12 to bring a leg there, as in ${HOW}`);
    else if (to) wires.push([from, to]);
    else want.push(from);
  }
  if (!seen.length && !want.length && !wires.length && !legs.length) throw new Error(`holes needs what you see and what you want: ${HOW}`);
  return { kind, seen, want, wires, legs };
}

/** What a line comes to, in words for the model. */
function answer({ kind = 'small', seen, want, wires, legs }) {
  const names = [...want, ...wires.flat(), ...legs.map((l) => l.to)];
  const r = locate({ board: kind, seen, want: names }), out = [], done = (n) => r.at[n];
  const single = want.filter(done);
  if (single.length) out.push(`Click at: ${single.map((n) => `${n} ${done(n).join(',')}`).join(' · ')}.`);
  const about = names.filter((n) => r.about[n]);
  if (about.length) out.push(`Only about, not for a click: ${[...new Set(about)].map((n) => `${n} ${r.about[n].join(',')}`).join(' · ')}.`);
  const ready = wires.filter(([a, b]) => done(a) && done(b)), fit = r.fits.board;
  if (ready.length) {
    const ends = ready.map(([a, b]) => ({ a, b, u: fit && [a, b].map((n) => fit.back(done(n))) }));
    const ways = fit ? route(ends.map(({ u }) => ({ a: u[0], b: u[1] })), { board: kind, others: r.fits.uno ? [circuits.unoBox(fit, r.fits.uno)] : [] }) : ends.map(() => []);
    ends.forEach(({ a, b }, i) => out.push(`Wire ${a} to ${b}: click ${[done(a), ...ways[i].map((p) => fit.put(p).map(Math.round)), done(b)].map((p) => p.join(' ')).join(', click ')}.`));
  }
  for (const { leg, to } of legs) if (done(to)) {
    const [dx, dy] = shift(leg, done(to));
    out.push(Math.hypot(dx, dy) < 2 ? `That leg is on ${to} already.` : `That leg to ${to}: drag the part by ${dx} across and ${dy} down, so from X Y to X${dx < 0 ? '-' : '+'}${Math.abs(dx)} Y${dy < 0 ? '-' : '+'}${Math.abs(dy)}.`);
  }
  const f = r.fits.board || r.fits.uno;
  if (f && out.length) out.push(`Holes are ${Math.round(f.pitch * 10) / 10} pixels apart${f.off.length > 2 ? `, those you gave fit within ${Math.round(f.worst * 10) / 10}` : ''}. Good until the view moves.`);
  if (f && !names.length) out.push(`The holes fit: they are ${Math.round(f.pitch * 10) / 10} pixels apart. Now name what you need: holes: a12 a5>uno.8`);
  return { text: [...out, ...r.notes].join(' '), any: out.length > 0, fits: r.fits };
}

/** The typed steps to build what Bob made last, of native shapes. */
function shapeSteps(made) {
  const { run } = require('../craft/shape/scad'), { PROGRAM } = require('../craft/shape/library'), native = require('../craft/shape/native');
  const plan = solids.plan(native.list(run(made.source, { library: PROGRAM }).parts));
  return plan.steps.length > MOST ? `By hand that would be ${plan.steps.length} steps: press Import and choose the STL in ${made.folder} instead.` : `${solids.lines(plan)}${plan.whole ? `\nThe file is in ${made.folder}.` : ''}`;
}

/** The steps for the circuit that Bob planned last, and its pixels once some holes were seen. */
function circuitSteps(made, seen) {
  const { parse: read } = require('../craft/circuit/parse'), { plan, where } = require('../craft/circuit/breadboard'), c = read(made.source);
  const ready = circuits.plan(circuits.fromCraft(c, plan(c), where), seen);
  return `${circuits.lines(ready)}${c.sketch && !seen ? `\nThe sketch:\n${c.sketch.trim().slice(0, LONG)}${c.sketch.trim().length > LONG ? `\n(cut here, all of it is in ${made.folder})` : ''}` : ''}`;
}

const pack = (module.exports = {
  last: null, // (tool) => what was made with it last, with its source; from ../parts/tinkercad
  order: 74,
  notes: [{
    key: 'tinkercad.js',
    apps: ['tinkercircuits'],
    asked: /\btinker ?cad\b(?=.*\b(?:circuits?|arduino|leds?|breadboards?|wir\w+|resistors?|simulat\w+)\b)|\b(?:circuits?|arduino|leds?|breadboards?|wir\w+|resistors?|simulat\w+)\b.*\btinker ?cad\b/i,
    text: `Tinkercad Circuits: \`holes\` gives exact pixels, so never guess where a hole is.
holes a1=X,Y j1=X,Y a30=X,Y: a12 f12 uno.13   you say where you see two or three holes, far apart (zoom first), and get the places of others. 1 is on the left, a at the bottom. mini or full before them for the other breadboards
+t3 -b5 are rail holes, top and bottom: give one that you see as well, +t1=X,Y. The Uno: give uno.13=X,Y uno.0=X,Y uno.A5=X,Y
holes: a5>uno.8   the clicks of a wire with its bends. holes: 512,300>a12   how far to drag a part whose leg is at 512,300
Later only \`holes: a14 b3\`, until the view is moved or zoomed. Click the first one, zoom to see that it is right, then do the rest in one go.`,
  }],
  ops: {
    holes: {
      quiet: true,
      parse,
      describe: () => 'Measuring the breadboard',
      run: async (agent, cmd, { batch }) => {
        const last = known.get(agent);
        const seen = cmd.seen.length ? cmd.seen : last?.seen, kind = cmd.kind || (cmd.seen.length ? 'small' : last?.kind) || 'small';
        if (!seen?.length) throw new Error(`say first where you see two or three holes: ${HOW}`);
        for (const [n] of cmd.seen) if (!hole(n, kind)) throw new Error(`${n} is no hole of a ${BOARDS[kind].called}; write small, mini or full first, and names such as a1, +t1, uno.13`);
        const r = answer({ ...cmd, kind, seen });
        // What did not fit is not kept: the next line has to look again.
        if (cmd.seen.length) {
          if (Object.keys(r.fits).length) known.set(agent, { seen, kind });
          else known.delete(agent);
        }
        if (!r.any) throw new Error(r.text || 'no hole could be placed');
        batch.notes.push(r.text);
      },
    },
    tinker: {
      quiet: true,
      words: true,
      parse(rest) {
        const what = /^\s*(shape|circuit)\s*$/i.exec(rest)?.[1];
        if (!what) throw new Error('write tinker shape or tinker circuit: the steps to build in Tinkercad what `craft shape` or `craft circuit` made last');
        return { what: what.toLowerCase() };
      },
      describe: () => 'Looking up the steps',
      run: async (agent, { what }, { batch }) => {
        const made = pack.last?.(what);
        if (!made) throw new Error(`nothing has been made with \`craft ${what}\` yet: do that first`);
        const last = known.get(agent);
        batch.notes.push(`“${made.title}”, step by step.\n${what === 'shape' ? shapeSteps(made) : circuitSteps(made, last?.seen)}`);
      },
    },
  },
  answer,
});
