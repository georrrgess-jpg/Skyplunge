'use strict';
// Chemistry as it is spoken, for ./equation.js: "two H two plus O two yields two H two O" becomes \ce{2H2 + O2 -> 2H2O}.
// Every letter has to be an element, and whether both sides hold the same atoms is counted and said.
const ELEMENTS = new Set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pt Au Hg Tl Pb Bi Rn Ra U W'.split(' '));
const NAMES = { 'carbon dioxide': 'CO2', 'carbon monoxide': 'CO', 'hydrochloric acid': 'HCl', 'sulfuric acid': 'H2SO4', 'sulphuric acid': 'H2SO4', 'nitric acid': 'HNO3', 'sodium hydroxide': 'NaOH', 'sodium chloride': 'NaCl', 'calcium carbonate': 'CaCO3', 'calcium oxide': 'CaO', 'calcium hydroxide': 'Ca(OH)2', 'hydrogen peroxide': 'H2O2', 'sulfur dioxide': 'SO2', 'nitrogen dioxide': 'NO2', 'magnesium oxide': 'MgO', 'iron oxide': '', 'silver nitrate': 'AgNO3', 'silver chloride': 'AgCl', 'potassium hydroxide': 'KOH', 'sodium bicarbonate': 'NaHCO3',
  water: 'H2O', oxygen: 'O2', hydrogen: 'H2', nitrogen: 'N2', chlorine: 'Cl2', methane: 'CH4', ethane: 'C2H6', propane: 'C3H8', butane: 'C4H10', ethanol: 'C2H5OH', glucose: 'C6H12O6', ammonia: 'NH3', ozone: 'O3', sodium: 'Na', magnesium: 'Mg', iron: 'Fe', copper: 'Cu', zinc: 'Zn', aluminum: 'Al', aluminium: 'Al', carbon: 'C', sulfur: 'S', sulphur: 'S', calcium: 'Ca', potassium: 'K', silver: 'Ag' };
const NUMBERS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const ARROWS = [[/\b(?:is |are )?in equilibrium with\b|\breversibly (?:yields?|gives?|forms?)\b|⇌|<=>/gi, '<=>'], [/\b(?:yields?|gives?|produces?|forms?|(?:reacts?|combines?) to (?:give|form|produce|yield)|becomes?|goes to|turns into)\b|→|->|⟶/gi, '->']];
const STATES = { solid: '(s)', liquid: '(l)', gas: '(g)', aqueous: '(aq)' };
const KNOWN = new Set(Object.values(NAMES).filter(Boolean).concat('SO4 PO4 NH4 NO3 CO3 C2H4 C2H2 CaCl2 MgCl2 Fe2O3 Al2O3 SiO2 N2O CH3OH CH3COOH KMnO4 H3PO4 HF HBr H2S SO3 N2O4'.split(' ')));

/** Letters and numbers to one formula with elements, or null. @returns { text, atoms, charge } */
function substance(words) {
  let text = '', i = 0, sum = 0;
  const atoms = {}, group = [], add = (el, n) => { atoms[el] = (atoms[el] || 0) + n; };
  let count = 1;
  if (/^\d+$/.test(words[0])) { count = Number(words[0]); i = 1; }
  if (i >= words.length) return null;
  while (i < words.length) {
    const w = words[i], two = words[i + 1] && /^[A-Za-z]$/.test(w) && /^[A-Za-z]$/.test(words[i + 1]) ? w.toUpperCase() + words[i + 1].toLowerCase() : '';
    if (w === '(') { group.push({ at: text.length, atoms: { ...atoms } }); for (const k of Object.keys(atoms)) delete atoms[k]; text += '('; i++; continue; }
    if (w === ')') { const g = group.pop(); if (!g) return null; let n = 1; if (/^\d+$/.test(words[i + 1] || '')) { n = Number(words[i + 1]); i++; } const own = { ...atoms }; for (const k of Object.keys(atoms)) delete atoms[k]; for (const [k, v] of Object.entries(g.atoms)) add(k, v); for (const [k, v] of Object.entries(own)) add(k, v * n); text += `)${n > 1 ? n : ''}`; i++; continue; }
    if (w === 'minus' || w === '+') { // a charge, at the very end
      let n = 1; while (words[i + n] === w) n++;
      if (i + n !== words.length || !text) return null;
      const m = /^(.*\D)(\d)(\d)$/.exec(text), digit = /^\D+(\d)$/.exec(text);
      if (n > 1) { sum = n; } else if (m) { text = m[1] + m[2]; sum = Number(m[3]); add(m[1].match(/[A-Z][a-z]?$/)?.[0] || '', Number(m[2]) - Number(m[2] + m[3])); } else if (digit && /^(?:Ca|Mg|Fe|Cu|Zn|Al|Ba|Sr|Pb|Sn|Ni|Co|Mn|Cr|Hg|O|S)\d$/.test(text)) { sum = Number(digit[1]); const el = text.slice(0, -1); atoms[el] = 1; text = el; } else sum = 1;
      if (w === 'minus') sum = -sum;
      i += n;
      break;
    }
    if (STATES[w]) { if (i !== words.length - 1) return null; text += ` ${STATES[w]}`; i++; continue; }
    let el = '';
    if (/^[A-Z][a-z]$/.test(w) && ELEMENTS.has(w)) { el = w; i++; } else if (/^[A-Z][A-Za-z\d()]+$/.test(w) && (w.match(/[A-Z][a-z]?\d*|[()]\d*/g) || []).join('') === w) { // written by the hearing already: H2O
      const all = [...w.matchAll(/([A-Z][a-z]?)(\d*)|\(([^()]*)\)(\d*)/g)];
      for (const [, e, n, g, gn] of all) {
        if (e) { if (!ELEMENTS.has(e)) return null; add(e, Number(n || 1)); } else for (const [, ge, gen] of g.matchAll(/([A-Z][a-z]?)(\d*)/g)) { if (!ELEMENTS.has(ge)) return null; add(ge, Number(gen || 1) * Number(gn || 1)); }
      }
      text += w;
      i++;
      continue;
    } else if (/^[A-Za-z]$/.test(w)) {
      // "C O two" is carbon and oxygen, "C l" is chlorine, "C o" can only be cobalt when it is written like that
      const pair = two && ELEMENTS.has(two), alone = ELEMENTS.has(w.toUpperCase()), next = words[i + 1];
      if (pair && (/^[a-z]$/.test(next) && /^[A-Z]$/.test(w) || !ELEMENTS.has(next.toUpperCase()) || !alone)) { el = two; i += 2; } else if (alone) { el = w.toUpperCase(); i++; } else return null;
    } else return null;
    let n = 1;
    if (/^\d+$/.test(words[i] || '')) { n = Number(words[i]); i++; }
    text += el + (n > 1 ? n : '');
    add(el, n);
    if (/^\d$/.test(words[i] || '') && /^(?:minus|\+)$/.test(words[i + 1] || '')) { text += words[i]; add(el, Number(`${n}${words[i]}`) - n); i++; }
  }
  if (!text || group.length) return null;
  return { text: `${count > 1 ? count : ''}${text}${sum ? `^${Math.abs(sum) > 1 ? Math.abs(sum) : ''}${sum > 0 ? '+' : '-'}` : ''}`, atoms: Object.fromEntries(Object.entries(atoms).map(([k, v]) => [k, v * count])), charge: sum * count, bare: text };
}

function reaction(spoken) {
  let s = ` ${String(spoken).trim().replace(/[.!?]+$/, '')} `.replace(/^\s*(?:(?:please|write|type|insert|add|give me|the|a|chemical|reaction|equation|formula|for|of|as|:)\s+)*/i, ' ');
  for (const [re, to] of ARROWS) s = s.replace(re, ` ${to} `);
  const arrow = /<=>|->/.exec(s)?.[0];
  if ((s.match(/<=>|->/g) || []).length > 1) return null;
  let named = false;
  for (const [n, f] of Object.entries(NAMES)) if (f) s = s.replace(new RegExp(`\\b${n}\\b`, 'gi'), () => { named = true; return ` ${f} `; });
  s = s.replace(/\b(?:open|left) (?:paren(?:thesis)?|bracket)\b|\((?=\s|[A-Z]\s)/gi, ' ( ').replace(/\b(?:close|right) (?:paren(?:thesis)?|bracket)\b/gi, ' ) ');
  const words = s.trim().split(/\s+/).map((w) => { const n = NUMBERS.indexOf(w.toLowerCase()); return n >= 0 ? String(n) : /^(?:plus|\+)$/i.test(w) ? '+' : /^(?:minus|-)$/i.test(w) ? 'minus' : /^(?:solid|liquid|gas|aqueous)$/i.test(w) ? w.toLowerCase() : w; });
  if (!arrow) { // a formula alone counts only when it is one that is known
    if (named && words.length === 1) return null;
    const one = substance(words);
    return one && KNOWN.has(one.bare) && words.length > 1 ? { latex: `\\ce{${one.text}}`, notes: [] } : null;
  }
  const at = words.indexOf(arrow), sides = [words.slice(0, at), words.slice(at + 1)].map((side) => {
    const parts = [[]];
    side.forEach((w, i) => {
      const next = side[i + 1];
      // "N a plus plus C l minus": a plus with another plus or nothing behind it is a charge
      if ((w === '+' && parts.at(-1).length && next !== undefined && next !== '+') || (w === 'and')) parts.push([]);
      else parts.at(-1).push(w);
    });
    return parts.map(substance);
  });
  if (sides.some((side) => !side.length || side.some((x) => !x))) return null;
  const count = (side) => { const all = { charge: 0 }; for (const x of side) { all.charge += x.charge; for (const [k, v] of Object.entries(x.atoms)) if (v) all[k] = (all[k] || 0) + v; } return all; }, [a, b] = sides.map(count);
  const off = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => (a[k] || 0) !== (b[k] || 0));
  const elements = Object.keys(a).length + Object.keys(b).length;
  if (elements < 4) return null;
  return { latex: `\\ce{${sides[0].map((x) => x.text).join(' + ')} ${arrow} ${sides[1].map((x) => x.text).join(' + ')}}`, notes: off.length ? [`It isn’t balanced: ${off.map((k) => (k === 'charge' ? `the charge is ${a[k] || 0} before and ${b[k] || 0} after` : `${a[k] || 0} ${k} before, ${b[k] || 0} after`)).join('; ')}.`] : [] };
}

module.exports = { reaction };
