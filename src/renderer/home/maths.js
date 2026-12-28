// Text with maths in it, as it is set on the pages for learning and on paper. Between two $ stands a formula in plain signs,
// "$x^2 + 3/4$", or in those that models like to write, "$\frac{3}{4}$". It becomes MathML, which Chromium sets itself.
const NS = 'http://www.w3.org/1998/Math/MathML';
const GREEK = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω', infty: '∞', infinity: '∞', degree: '°', circ: '°', ell: 'ℓ', hbar: 'ℏ', partial: '∂', nabla: '∇', angle: '∠', emptyset: '∅',
};
const SIGNS = {
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', sim: '∼', equiv: '≡', to: '→', rightarrow: '→', longrightarrow: '→', leftarrow: '←', Rightarrow: '⇒', implies: '⇒', rightleftharpoons: '⇌', leftrightarrow: '↔', propto: '∝',
  in: '∈', notin: '∉', cup: '∪', cap: '∩', subset: '⊂', subseteq: '⊆', forall: '∀', exists: '∃', perp: '⊥', parallel: '∥', ldots: '…', cdots: '⋯', dots: '…', mid: '|', therefore: '∴',
};
const NAMED = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'log', 'ln', 'exp', 'lim', 'max', 'min', 'det', 'gcd', 'lcm', 'mod']);
const LARGE = { sum: '∑', prod: '∏', int: '∫', oint: '∮' };
const UNITS = new Set('m s g l h n j w v a k c t km cm mm nm kg mg ml kj kw kwh hz mol min pa kpa atm ev ms usd eur ft lb oz mph rad deg cm² m² m³'.split(' '));
const PAIR = { '->': '→', '<-': '←', '=>': '⇒', '<=': '≤', '>=': '≥', '!=': '≠', '+-': '±', '==': '=', '<->': '↔', '<=>': '⇌' };
const LONGEST = 400;

function cut(s) {
  const out = [];
  let space = false;
  for (let i = 0; i < s.length; ) {
    const rest = s.slice(i), put = (t, n) => (out.push({ ...t, space }), (space = false), (i += n));
    let m;
    if ((m = /^\s+/.exec(rest))) (space = true), (i += m[0].length);
    else if ((m = /^\\([a-zA-Z]+)/.exec(rest))) put({ word: m[1], slash: true }, m[0].length);
    else if ((m = /^\\[,;:! ]/.exec(rest))) (space = true), (i += 2);
    else if ((m = /^\\([{}%$_&#|])/.exec(rest))) put({ sign: m[1] }, 2);
    else if ((m = /^(?:<=>|<->|->|<-|=>|<=|>=|!=|==|\+-)/.exec(rest))) put({ sign: PAIR[m[0]] }, m[0].length);
    else if ((m = /^(?:\d+(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)/.exec(rest))) put({ number: m[0] }, m[0].length);
    else if ((m = /^[\p{L}]+/u.exec(rest))) put({ word: m[0] }, m[0].length);
    else if (rest[0] === '\\') i++;
    else put({ sign: rest[0] }, 1);
  }
  return out;
}

/** The parts of a formula, each a name of MathML with what is in it. `held` were brackets, which go where they have done their work. */
export function read(text) {
  const list = cut(String(text).slice(0, LONGEST));
  let i = 0;
  const leaf = (tag, v, set = {}) => ({ tag, text: v, ...set }), row = (kids) => (kids.length === 1 ? kids[0] : { tag: 'mrow', kids });
  const free = (n) => (n?.held ? row(n.held) : n || { tag: 'mrow', kids: [] });
  const group = (end) => {
    const kids = run(end);
    if (list[i]?.sign === end) i++;
    return kids;
  };
  const argument = () => {
    if (list[i]?.sign === '{') return i++, row(group('}'));
    if (list[i]?.sign === '-') return i++, row([leaf('mo', '−'), free(atom())]);
    return free(atom());
  };
  function word({ word: w, slash }, before) {
    if (w === 'frac' || w === 'dfrac' || w === 'tfrac') return { tag: 'mfrac', kids: [argument(), argument()] };
    if (w === 'sqrt' || w === 'root') {
      if (list[i]?.sign === '[') {
        i++;
        const nth = row(group(']'));
        return { tag: 'mroot', kids: [argument(), nth] };
      }
      return { tag: 'msqrt', kids: [argument()] };
    }
    if (slash && ['text', 'mathrm', 'textbf', 'mathbf', 'operatorname', 'mathit'].includes(w) && list[i]?.sign === '{') {
      const from = ++i;
      while (list[i] && list[i].sign !== '}') i++;
      return leaf('mtext', list.slice(from, i++).map((t, k) => (t.space && k ? ' ' : '') + (t.word || t.number || t.sign)).join(''));
    }
    if (slash && ['left', 'right', 'big', 'Big', 'displaystyle', 'quad', 'qquad'].includes(w)) return w.includes('quad') ? leaf('mtext', '\u2003') : null;
    if (slash && (w === 'vec' || w === 'overline' || w === 'bar' || w === 'hat')) return { tag: 'mover', kids: [argument(), leaf('mo', { vec: '→', hat: '^' }[w] || '‾', { stretchy: w === 'overline' })] };
    if (LARGE[w] && (slash || /^[_^(]$/.test(list[i]?.sign || ''))) return leaf('mo', LARGE[w], { large: w });
    if (GREEK[w]) return leaf('mi', GREEK[w]);
    if (slash && SIGNS[w]) return leaf('mo', SIGNS[w]);
    if (NAMED.has(w)) return leaf('mi', w, { upright: true, large: w === 'lim' ? 'lim' : '' });
    if (w.length === 1) return leaf('mi', w, before?.tag === 'mn' && list[i - 1].space && UNITS.has(w.toLowerCase()) ? { upright: true } : {});
    // "4ac" is a product, "speed" a word, "kg" after a number a unit; "NaCl" is one name.
    if (w.length <= 3 && !(UNITS.has(w.toLowerCase()) && before) && /^[a-z]+$/.test(w)) return { tag: 'mrow', kids: [...w].map((c) => leaf('mi', c)), run: true };
    return leaf('mtext', w);
  }
  function atom(before) {
    const t = list[i++];
    if (!t) return null;
    if (t.number) return leaf('mn', t.number);
    if (t.word) return word(t, before);
    if (t.sign === '(' || t.sign === '[') {
      const end = t.sign === '(' ? ')' : ']', kids = group(end);
      return { tag: 'mrow', kids: [leaf('mo', t.sign), ...kids, leaf('mo', end)], held: kids };
    }
    if (t.sign === '{') return row(group('}'));
    if (t.sign === '|') return leaf('mo', '|', { still: true });
    return leaf('mo', { '-': '−', '*': '·', "'": '′' }[t.sign] || t.sign);
  }
  function scripts(base) {
    let sub = null, sup = null;
    while (list[i] && /^[_^]$/.test(list[i].sign || '')) {
      const up = list[i++].sign === '^', v = argument();
      if (up) sup = v;
      else sub = v;
    }
    if (!sub && !sup) return base;
    const about = base || { tag: 'mrow', kids: [] }, over = about.large && about.large !== 'int' && about.large !== 'oint';
    // In "xy^2" only the y is squared.
    if (about.run) return { tag: 'mrow', run: true, kids: [...about.kids.slice(0, -1), { tag: sub && sup ? 'msubsup' : sub ? 'msub' : 'msup', kids: [about.kids.at(-1), sub, sup].filter(Boolean) }] };
    return { tag: over ? (sub && sup ? 'munderover' : sub ? 'munder' : 'mover') : sub && sup ? 'msubsup' : sub ? 'msub' : 'msup', kids: [about, sub, sup].filter(Boolean) };
  }
  const operator = (n) => n.tag === 'mo' && !n.large;
  function run(end) {
    const kids = [];
    while (i < list.length && list[i].sign !== end) {
      const t = list[i];
      if (t.sign === '/' && kids.length) {
        i++;
        let from = kids.length - 1;
        while (from > 0 && !operator(kids[from - 1]) && !kids[from].space) from--;
        const over = kids.splice(from), below = [];
        do below.push(list[i]?.sign === '{' ? argument() : scripts(atom()));
        while (below.at(-1) && below[0].tag !== 'mn' && !below[0].held && list[i] && !list[i].space && (list[i].word || list[i].number));
        const parts = below.filter(Boolean);
        kids.push({ tag: 'mfrac', kids: [over.length === 1 ? free(over[0]) : row(over), parts.length === 1 ? free(parts[0]) : row(parts)] });
        continue;
      }
      if (/^[_^]$/.test(t.sign || '')) {
        kids.push(scripts(kids.pop()));
        continue;
      }
      const a = atom(kids.at(-1));
      if (a) kids.push(Object.assign(scripts(a), { space: t.space }));
    }
    return kids;
  }
  const all = [];
  while (i < list.length) all.push(...run(''), ...(i < list.length ? [atom()] : []));
  return { tag: 'mrow', kids: all.filter(Boolean) };
}

// What grows when it has a line to itself: fractions, and large signs with limits.
const TALL = /\/|\\?(?:[dt]?frac|sum|prod|int|lim)/;

// "H_2O", "Na^+ + Cl^- -> NaCl": the signs of elements stand upright.
const CHEMISTRY = /^(?:[A-Z][a-z]?|_\{?\d+\}?|\^\{?\d*[+-]\}?|\d+|[()+\s]|->|<->|<=>|\\(?:to|rightarrow|rightleftharpoons))+$/;
const chemical = (s) => CHEMISTRY.test(s) && /[A-Z][a-z]?(?:_|\^)|[A-Z][a-z]?[A-Z]|[A-Z][a-z]/.test(s);

function build(n, doc, upright = false) {
  const el = doc.createElementNS(NS, n.tag);
  if (n.text !== undefined) {
    // A unit stands a little away from its number, a sign at the beginning close to it.
    el.textContent = n.text;
    if (n.tag === 'mi' && (n.upright || upright)) el.setAttribute('mathvariant', 'normal');
    if (n.still || n.stretchy === false) el.setAttribute('stretchy', 'false');
    if (n.tag === 'mtext' && n.space) el.textContent = `\u2009${n.text}`;
  }
  for (const k of n.kids || []) el.append(build(k, doc, upright));
  return el;
}
/** @returns a formula as an element  @param large it is a line of its own, in the middle  @param full nothing but formulas stands in its line, so that a fraction may be as tall as it is */
export function maths(text, { large = false, full = false, doc = document } = {}) {
  const el = doc.createElementNS(NS, 'math');
  if (large) el.setAttribute('display', 'block');
  else if (full && TALL.test(text)) el.setAttribute('displaystyle', 'true');
  el.append(build(read(text), doc, chemical(String(text).trim())));
  el.setAttribute('aria-label', String(text).replace(/\\/g, ''));
  return el;
}

// $…$ holds a formula when it could be one: "from $5 to $10" are prices.
const PART = /\$\$([^$]{1,400}?)\$\$|\$(?!\s)([^$\n]{1,300}?)(?<!\s)\$(?!\d)|\*\*(\S(?:[^*]*\S)?)\*\*|(?<![\w*])\*(\S(?:[^*\n]*\S)?)\*(?![\w*])|`([^`\n]{1,200})`|(_{3,})/g;
const PRICE = /^\d[\d.,]*\s+(?:[a-z]+\s+)+/i;
// "CO2" and "Ca2+" in plain words. The same list has drawing/text.js, for the words in drawings; a test holds the two together.
const KNOWN = /^(?:H2O2?|C?O2|O3|N2|H2|N2O[345]?|N[HO][234]|N2H4|CO3|[SP]O[2-4]|H2S|H[23][SPC]O[34]|HC?NO3|HCO3|(?:Ca|Mg|Ba)CO3|Na2?H?CO3|Na2SO4|(?:Cu|Mg|Ca|Ba|Zn|Fe)SO4|(?:Al|Fe|Cr)2O3|Fe3O4|(?:Si|Ti|Mn|Zr)O2|[CK][lM]?nO4|(?:Mg|Ca|Cu|Zn|Fe|Ba)Cl[23]|AlCl3|CCl4|Cl2|(?:Ca|Mg|Ba)\(OH\)2|C\d{0,2}H\d{1,2}(?:[A-Z][a-z]?\d{0,2}){0,8})$/;
const TYPED = /(?<![\p{L}\p{N}._-])(\d{0,2})((?:[A-Z][a-z]?\d{0,2}|\((?:[A-Z][a-z]?\d{0,2})+\)\d){1,10})(?![\p{L}\p{N}_])/gu, ION = /(?<![\p{L}\p{N}])(Ca|Mg|Fe|Cu|Zn|Ba|Mn)([23])\+(?!\d)/gu;
/** The words with the numbers of formulas made small. What is read from the page stays "CO2". */
export function small(text, make) {
  const out = [], s = String(text);
  if (!/\d/.test(s)) return [s];
  let at = 0;
  const put = (t) => t && (typeof out.at(-1) === 'string' ? out.push(out.pop() + t) : out.push(t));
  const found = [...[...s.matchAll(TYPED)].filter((m) => KNOWN.test(m[2])), ...s.matchAll(ION)].sort((a, b) => a.index - b.index);
  for (const m of found) {
    if (m.index < at) continue;
    put(s.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[2] && /^[23]$/.test(m[2])) put(m[1]), out.push(make('sup', `${m[2]}+`));
    else for (const bit of (put(m[1]), m[2].match(/\d+|\D+/g))) /\d/.test(bit) ? out.push(make('sub', bit)) : put(bit);
  }
  put(s.slice(at));
  return out;
}
/** Whether no word stands in the line of what lies between these places: "$3/4$ + ___ = 1", or one answer of four. */
function alone(s, from, to) {
  const line = s.slice(s.lastIndexOf('\n', from - 1) + 1, (s.indexOf('\n', to) + 1 || s.length + 1) - 1);
  return !/\p{L}/u.test(line.replace(PART, (all, big, formula) => (big || formula ? '' : all)));
}
/**
 * Words with **weight**, *slant*, `code` and $formulas$ in them; "___" is a gap.
 * @returns nodes  @param gap makes what stands in a gap, by its number  @param inside these words stand in a line with others
 */
export function rich(text, { gap = null, doc = document, inside = false } = {}) {
  const s = String(text ?? ''), out = [];
  let at = 0, gaps = 0;
  const plain = (t) => out.push(...small(t, (tag, n) => make(tag, [n], 'small')));
  const make = (tag, kids, cls) => {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    el.append(...kids);
    return el;
  };
  for (const m of s.matchAll(PART)) {
    if (m.index < at || (m[2] && PRICE.test(m[2]))) continue;
    if (m.index > at) plain(s.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[1] || m[2]) out.push(maths(m[1] || m[2], { large: !!m[1], full: !m[1] && !inside && alone(s, m.index, at), doc }));
    else if (m[3]) out.push(make('strong', rich(m[3], { doc, inside: true })));
    else if (m[4]) out.push(make('em', rich(m[4], { doc, inside: true })));
    else if (m[5]) out.push(make('code', [m[5]]));
    else out.push(gap ? gap(gaps++) : make('span', ['\u2003\u2003\u2003'], 'gap'));
  }
  if (at < s.length) plain(s.slice(at));
  return out;
}
/** Paragraphs and "- item" lists of it. */
export function prose(text, { doc = document } = {}) {
  const out = [];
  for (const block of String(text ?? '').trim().split(/\n\s*\n|\n(?=[-•] )|(?<=^[-•] .*)\n/m)) {
    const item = /^\s*[-•]\s+([^]*)$/.exec(block);
    if (item) {
      if (out.at(-1)?.tagName?.toLowerCase() !== 'ul') out.push(doc.createElement('ul'));
      const li = doc.createElement('li');
      li.append(...rich(item[1], { doc }));
      out.at(-1).append(li);
    } else if (block.trim()) {
      const p = doc.createElement('p');
      p.append(...rich(block.trim(), { doc }));
      out.push(p);
    }
  }
  return out;
}
