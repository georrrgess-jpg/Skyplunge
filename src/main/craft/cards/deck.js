'use strict';
// Study cards as the model writes them, a few plain lines for each, and as they are laid out for Anki and Quizlet. The reader is
// strict: what it does not know is an error that says how to mend it, and nothing but a handful of tags ever gets into a card.
//
//   read(source) => { cards: [{ kind: 'basic' | 'both' | 'cloze', deck, tags, q, a, e, s, line }], decks, errors }
//   html(text), plain(text), blanks(card) => [[question, answer]]
const TAGS = 'b|i|u|sub|sup|code|br', MOST = 400, LONGEST = 1800;
const FIELDS = { q: 'q', a: 'a', c: 'c', e: 'e', s: 's' };
const NAMES = 'deck, tags, both, Q, A, C, E, S';

const TAG = new RegExp(`<(/?)(${TAGS})\\s*/?>`, 'gi');
const escape = (s) => s.replace(/&(?!(?:amp|lt|gt|quot|nbsp|#\d{1,6});)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MATHS = /(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/;

/** What a card shows, as safe HTML: everything is escaped, and a few tags come back when each is opened and closed. */
function html(text) {
  const kept = [], open = [], keep = (x) => { kept.push(x); return `\u0001${kept.length - 1}\u0002`; };
  let s = String(text).split(MATHS).map((part, i) => (i % 2 ? keep(escape(part)) : part.replace(/`([^`\n]+)`/g, (_, code) => keep(`<code>${escape(code)}</code>`)))).join('')
    .replace(/\*\*(\S(?:[^*\n]*\S)?)\*\*/g, '<b>$1</b>').replace(TAG, (_, shut, name) => keep(`<${shut}${name.toLowerCase()}>`));
  s = escape(s).replace(/\n/g, '<br>').replace(/\u0001(\d+)\u0002/g, (_, n) => {
    const tag = kept[n], m = /^<(\/?)(\w+)>$/.exec(tag);
    if (!m || (m[2] === 'br' && !m[1])) return tag;
    if (!m[1]) { open.push(m[2]); return tag; }
    if (open.at(-1) !== m[2]) return '';
    open.pop();
    return tag;
  });
  while (open.length) s += `</${open.pop()}>`;
  return s;
}

const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', n: 'ⁿ', i: 'ⁱ' }, SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', n: 'ₙ', i: 'ᵢ' };
const SIGNS = { times: '×', cdot: '·', div: '÷', pm: '±', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', to: '→', rightarrow: '→', longrightarrow: '→', Rightarrow: '⇒', infty: '∞', int: '∫', sum: '∑', prod: '∏', partial: '∂', nabla: '∇', in: '∈', forall: '∀', exists: '∃', degree: '°', circ: '°', ldots: '…', dots: '…', cdots: '…', rightleftharpoons: '⇌', propto: '∝',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω' };
const small = (of, mark) => (_, a, b) => { const t = a ?? b; return [...t].every((c) => of[c]) ? [...t].map((c) => of[c]).join('') : `${mark}${t.length > 1 ? `(${t})` : t}`; };
/** Maths as plain signs, for programs that cannot set it. What is too much for a line keeps its LaTeX. */
function signs(tex) {
  let s = tex.replace(/^\\[([]|\\[)\]]$/g, '').trim();
  s = s.replace(/\\ce\{([^{}]*)\}/g, (_, c) => c.replace(/<=>/g, ' ⇌ ').replace(/->/g, ' → ').replace(/\^\{?([\d+-]+)\}?/g, (__, x) => [...x].map((y) => SUP[y] || y).join('')).replace(/(?<=[A-Za-z)\]])\d+/g, (d) => [...d].map((x) => SUB[x]).join('')).replace(/\s+/g, ' ').trim());
  s = s.replace(/\\(lim|max|min)_\{([^{}]*)\}/g, '$1 ($2) ');
  for (let n = 0; n < 4; n++) {
    s = s.replace(/\\(?:text|mathrm|mathbf|operatorname|mathit)\{([^{}]*)\}/g, '$1').replace(/\\sqrt\{([^{}]*)\}/g, (_, x) => (x.length > 1 ? `√(${x})` : `√${x}`))
      .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a, b) => `${/^[\w\\.]+$/.test(a) ? a : `(${a})`}/${/^[\w\\.]+$/.test(b) ? b : `(${b})`}`).replace(/\^(?:\{([^{}]*)\}|(\w|\+|-))/g, small(SUP, '^')).replace(/_(?:\{([^{}]*)\}|(\w))/g, small(SUB, '_'));
  }
  s = s.replace(/\\([A-Za-z]+)/g, (all, w) => SIGNS[w] || (/^(?:sin|cos|tan|ln|log|exp|lim|max|min)$/.test(w) ? w : /^(?:left|right|displaystyle|quad|qquad|big|Big)$/.test(w) ? ' ' : all)).replace(/\\[,;:! ]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.replace(/\^°/g, '°');
}

/** A card as words alone, on one line. */
function plain(text) {
  return String(text).split(MATHS).map((p, i) => (i % 2 ? signs(p) : p.replace(/<br\s*\/?>/gi, ' ').replace(/<sup>([\d+-]+)<\/sup>/gi, (_, x) => [...x].map((c) => SUP[c] || c).join('')).replace(/<sub>(\d+)<\/sub>/gi, (_, x) => [...x].map((c) => SUB[c]).join('')).replace(TAG, '').replace(/\*\*(\S(?:[^*\n]*\S)?)\*\*/g, '$1').replace(/`([^`\n]+)`/g, '$1')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'))).join('').replace(/\s+/g, ' ').trim();
}

/** The gaps of a cloze card. Braces of a formula do not close a gap. @returns { parts: ['text' | { n, text, hint }], bad } */
function gaps(text) {
  const parts = [], open = /\{\{c(\d+)::/g;
  let at = 0, m;
  while ((m = open.exec(text))) {
    parts.push(text.slice(at, m.index));
    let i = open.lastIndex, deep = 0, end = -1;
    for (; i < text.length; i++) {
      if (text[i] === '\\') { i++; continue; }
      if (text[i] === '{') { if (/^\{\{c\d+::/.test(text.slice(i))) return { parts, bad: 'a gap inside a gap' }; deep++; } else if (text[i] === '}') { if (deep) deep--; else { end = i; break; } }
    }
    if (end < 0 || text[end + 1] !== '}') return { parts, bad: 'a gap that is not closed with }}' };
    const inside = text.slice(open.lastIndex, end), cut = inside.indexOf('::');
    parts.push({ n: Number(m[1]), text: (cut < 0 ? inside : inside.slice(0, cut)).trim(), hint: cut < 0 ? '' : inside.slice(cut + 2).trim() });
    at = open.lastIndex = end + 2;
  }
  parts.push(text.slice(at));
  return { parts, bad: parts.some((p) => typeof p === 'string' && /\{\{c\d*:/.test(p)) ? 'a gap that is not written {{c1::word}}' : '' };
}

const apart = (s) => s.replace(/\}(?=\}|$)/g, '} ').replace(/::/g, ': :'); // Anki ends a gap at the first }}
/** A cloze text for Anki: formulas around and inside the gaps cannot be mistaken for the end of one. */
const clozeHtml = (text) => gaps(text).parts.map((p) => (typeof p === 'string' ? html(p) : `{{c${p.n}::${apart(html(p.text))}${p.hint ? `::${apart(html(p.hint))}` : ''}}}`)).join('');
const outer = (text) => { // a formula that a gap stands in is one formula; what is between the gaps is escaped only
  if (!/\\\((?:(?!\\\))[\s\S])*\{\{c\d+::/.test(text)) return clozeHtml(text);
  const kept = [], marked = gaps(text).parts.map((p) => (typeof p === 'string' ? p : (kept.push(p), `\u0003${kept.length - 1}\u0004`))).join('');
  return html(marked).replace(/\u0003(\d+)\u0004/g, (_, n) => { const p = kept[n], own = MATHS.test(p.text) ? html(p.text) : escape(p.text); return `{{c${p.n}::${apart(own)}${p.hint ? `::${apart(html(p.hint))}` : ''}}}`; });
};

/** A cloze as questions with an answer, for programs that have none: one for each number. */
function blanks(card) {
  const { parts } = gaps(card.q), numbers = [...new Set(parts.filter((p) => typeof p !== 'string').map((p) => p.n))].sort((a, b) => a - b);
  return numbers.map((n) => [plain(parts.map((p) => (typeof p === 'string' ? p : p.n !== n ? p.text : p.hint ? `_____ (${p.hint})` : '_____')).join('')), parts.filter((p) => p.n === n).map((p) => plain(MATHS.test(p.text) ? p.text : /\\[a-z]|[\^_]/i.test(p.text) ? `\\(${p.text}\\)` : p.text)).filter((x, i, all) => all.indexOf(x) === i).join(', ')]);
}

const KEY = /^(deck|tags|both|reversed?|q|a|c|e|s|question|answer|cloze|extra|source|front|back)\s*:\s*(.*)$/i;
const SHORT = { question: 'q', front: 'q', answer: 'a', back: 'a', cloze: 'c', extra: 'e', source: 's', reverse: 'both', reversed: 'both' };

/** Reads the source. An empty line or the next Q: or C: ends a card. */
function read(source) {
  const errors = [], cards = [], decks = new Set();
  let deck = '', tags = [], now = null, last = '', maths = false;
  const lines = String(source).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').split('\n');
  const wrong = (line, text) => { if (errors.length < 40) errors.push(`Line ${line}: ${text}`); };
  const close = () => {
    if (now) {
      const { line } = now, all = [now.q, now.a, now.c, now.e, now.s].filter(Boolean);
      if (now.c !== undefined && (now.q !== undefined || now.a !== undefined)) wrong(line, 'a card is either Q: and A:, or C:, not both. Put an empty line between them.');
      else if (now.c !== undefined) {
        const { parts, bad } = gaps(now.c), holes = parts.filter((p) => typeof p !== 'string');
        if (bad) wrong(line, `there is ${bad}. Write {{c1::word}} or {{c1::word::hint}}.`);
        else if (!holes.length) wrong(line, 'a C: card needs a gap: {{c1::word}}.');
        else if (holes.some((h) => !plain(h.text))) wrong(line, 'there is an empty gap.');
        else if (Math.min(...holes.map((h) => h.n)) !== 1 || Math.max(...holes.map((h) => h.n)) > 9) wrong(line, 'gaps are numbered from c1, up to c9.');
      } else if (!now.q?.trim()) wrong(line, 'a card has no question. Begin it with Q:.');
      else if (!now.a?.trim()) wrong(line, 'there is no answer. Put an A: line below the question.');
      else if (/\{\{c\d+::/.test(now.q + now.a)) wrong(line, 'gaps belong into a C: card, not into Q: or A:.');
      if (!deck) wrong(line, 'no deck yet. The first line is "deck: Name" or "deck: Subject::Topic".');
      for (const text of all) {
        if (text.length > LONGEST) wrong(line, `a field has ${text.length} letters. A card holds one fact.`);
        if (text.split('\\(').length !== text.split('\\)').length || text.split('\\[').length !== text.split('\\]').length) wrong(line, 'a formula is not closed: \\( … \\).');
        if (/\$[^$\n]*[\\^_=][^$\n]*\$/.test(text.replace(/\\\(.*?\\\)/gs, ''))) wrong(line, 'formulas stand between \\( and \\), not between $.');
        if (/<(?:img|script|style|iframe|a|audio|video|table|div|span|ul|ol|li|p|h\d|font|svg|link)\b/i.test(text.replace(/`[^`]*`/g, ''))) wrong(line, 'only the tags <b> <i> <u> <sub> <sup> <code> <br> are possible in a card, no pictures, lists or tables.');
        if (/\[sound:|\[latex\]|\[\${1,2}\]|\[anki:/i.test(text)) wrong(line, 'sounds and [latex] are not possible. Formulas stand between \\( and \\).');
      }
      cards.push({ kind: now.c !== undefined ? 'cloze' : now.both ? 'both' : 'basic', deck, tags: [...tags], q: (now.c ?? now.q ?? '').trim(), a: (now.a || '').trim(), e: (now.e || '').trim(), s: (now.s || '').trim(), line });
      decks.add(deck);
    }
    now = null;
    last = '';
  };
  lines.forEach((raw, i) => {
    const line = raw.replace(/\s+$/, ''), n = i + 1, m = KEY.exec(line);
    if (!line.trim()) { if (now && (now.a !== undefined || now.c !== undefined) && !maths) close(); return; }
    if (/^\s*(?:#|---+$|```)/.test(line) && !last) return; // a remark
    if (/^(?:#|---+$)/.test(line)) { close(); return; }
    if (!m) {
      if (!now || !last) wrong(n, `“${line.slice(0, 40)}” belongs to no card. Lines begin with one of ${NAMES}.`);
      else {
        now[last] += `\n${line.trim()}`;
        maths = now[last].split('\\[').length !== now[last].split('\\]').length;
      }
      return;
    }
    const key = SHORT[m[1].toLowerCase()] || m[1].toLowerCase(), value = m[2].trim();
    if (key === 'deck') {
      close();
      deck = value.replace(/["\u0000-\u001f]/g, '').split('::').map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 5).join('::').slice(0, 120);
      if (!deck) wrong(n, 'the deck has no name.');
    } else if (key === 'tags') {
      if (now) now.tags = value; // tags of one card do not exist: they count from here on
      if (now) close();
      tags = [...new Set(value.split(/[\s,]+/).map((t) => t.replace(/^#/, '').replace(/["*:]+$/, '').replace(/["*]/g, '')).filter(Boolean))].slice(0, 8);
    } else if (key === 'both') { if (now) now.both = /^(?:y|yes|true|1)\b/i.test(value); else wrong(n, 'both: stands inside a card, below its A: line.'); }
    else {
      if (now && (now[key] !== undefined || key === 'q' || key === 'c')) close();
      if (!now) { if (key !== 'q' && key !== 'c') { wrong(n, `${m[1]}: stands below a question. A card begins with Q: or C:.`); return; } now = { line: n }; }
      now[FIELDS[key]] = value;
      last = FIELDS[key];
      maths = value.split('\\[').length !== value.split('\\]').length;
    }
  });
  close();
  if (!cards.length && !errors.length) errors.push('There are no cards in it. Write "deck: Name", then cards with Q: and A:, or C:, with an empty line between them.');
  if (cards.length > MOST) errors.push(`${cards.length} cards are too many. ${MOST} is the most.`);
  return { cards, decks: [...decks], errors };
}

module.exports = { read, html, clozeHtml: outer, plain, signs, gaps, blanks, escape, MOST };
