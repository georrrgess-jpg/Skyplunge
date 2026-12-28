'use strict';
// How a build plan is put in words: what a joint needs, what is on a board, what Bob says at each step.
const { screwName } = require('./bench');

const one = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const lines = {
  board: (b, u) => `${b.name}, ${b.nominal ? `${b.nominal}, ${Math.round(b.size[0] / 25.4 / 1.2) / 10} feet` : `${u.size(b.size.slice(0, 2))}, ${u.len(b.size[2])} thick`}`,
  /** What to buy of wood: the same board is there once, with how many of it. How each is sawn is another matter. */
  shopping(plan) {
    const n = new Map();
    for (const b of plan.buy) { const t = lines.board(b, plan.u); n.set(t, (n.get(t) || 0) + 1); }
    return [...n].map(([t, k]) => (k > 1 ? `${k} × ${t}` : t));
  },
  waste: (plan) => `${plan.buy.length === 1 ? 'One board is' : `${plan.buy.length} boards are`} enough. ${Math.round(plan.waste * 100)}% is left over. The saw’s own cut is counted, and the grain runs along each piece.${plan.big.length ? ` No usual board is large enough for ${plan.big.join(' and ')}: ask in the shop for that size, or glue it from two.` : ''}`,
  /** What fixes the pieces in this step */
  joint(plan, i) {
    const { u, steps } = plan, { joints } = steps[i] || { joints: [] };
    if (!joints.length) return '';
    const kinds = [...new Set(joints.map((j) => j.kind))], of = (k) => joints.filter((j) => j.kind === k), n = (k) => of(k).reduce((s, j) => s + j.places.length, 0), out = [];
    if (kinds.includes('screw')) { const names = [...new Set(of('screw').map((j) => screwName(j, u).replace('Wood screws, ', '')))]; out.push(`${one(n('screw'), 'screw')} ${names.join(' and ')}`); }
    if (kinds.includes('pocket')) out.push(`${one(n('pocket'), 'pocket-hole screw')}`);
    if (kinds.includes('nail')) out.push(one(n('nail'), 'small nail'));
    return `${out.join(', ')}${out.length ? ', and glue' : 'Glue'}.`;
  },
  /** One joint from close by: [what it is, how it is made] */
  close(plan, j) {
    const { u } = plan, a = plan.parts.find((p) => p.id === j.a), b = plan.parts.find((p) => p.id === j.b), name = (p) => p.name.toLowerCase(), first = `${name(a)} (${a.letter}) to ${name(b)} (${b.letter})`, bit = u.len(u.inches ? 25.4 / 8 : 3), n = j.places.length;
    if (j.kind === 'pocket') return [`Pocket holes: ${first}`, `Drill ${n === 1 ? 'a slanted hole' : `${n} slanted holes`} into the inside of the ${name(a)} with the jig, set to ${u.len(a.t)}. Glue the end, clamp it, and drive the screws from the inside, where nobody sees them.`];
    if (j.kind === 'nail') return [`Nails: ${first}`, `Put the nails in the middle of the edge under it, ${u.len(Math.max(1, u.round(b.t / 2)))} from the outside. Lean them a little: that holds better.`];
    if (j.kind === 'mitre') return ['Corner at 45 degrees', 'Put a little glue on both ends, wait a minute, and put on some more: ends of wood drink it. Press them together, wipe off what comes out, and leave it overnight.'];
    return [`Screws: ${first}`, `Drill ${n === 1 ? 'one hole' : `${n} holes`} of ${bit} through the ${name(a)}${a.turn ? '' : n > 1 ? `, the outer ones ${u.len(u.round(endOf(j, a, b)))} from the end` : ', in the middle'}. Widen ${n > 1 ? 'them at the top so that the heads sink in' : 'it at the top so that the head sinks in'}. Glue, clamp, and drive in ${screwName(j, u).replace('Wood screws, ', 'screws of ')}.`];
  },
  /** What he says at a step */
  step(plan, i) {
    const s = plan.steps[i];
    return `Step ${i + 1} of ${plan.steps.length}. ${s.title}. ${s.text}`;
  },
  /** What he says of the finished thing */
  first(plan) {
    const { u } = plan, [w, h, d] = plan.size.map((v) => { const n = u.round(v) / (u.inches ? 25.4 : 10); return Number((u.inches ? Math.round(n * 4) / 4 : n).toFixed(u.inches ? 2 : 1)); }), n = plan.pieces.reduce((s, p) => s + p.n, 0);
    const sizes = plan.what === 'frame' ? plan.about.split('. ')[0].replace(/ × /g, ' by ').replace(/"/g, ' inches').replace(/ inches by/, ' by').replace(/ cm$/, ' centimetres') : `It is ${w} ${u.inches ? 'inches' : 'centimetres'} wide, ${h} high and ${d} deep`; // the unit is said once
    return `${sizes}, in ${plan.wood.name}: ${n} pieces, ${plan.steps.length} steps.`;
  },
};
/** How far the first screw is from the end of the joint */
function endOf(j, a, b) {
  const all = j.places, k = [0, 1, 2].map((i) => Math.abs(all[0][i] - all.at(-1)[i])), along = k.indexOf(Math.max(...k)), lo = (p) => p.at[along] - p.size[along] / 2;
  return Math.max(5, Math.min(...all.map((q) => q[along])) - Math.max(lo(a), lo(b)));
}

module.exports = { lines };
