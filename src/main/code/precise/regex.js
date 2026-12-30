'use strict';
// Search patterns: whether they can be read, whether they may hang on an unlucky text, what other languages write
// differently, what a pattern says in plain words, and a proof with examples of what has to fit and what must not.
const vm = require('node:vm');

const MANY = Infinity;
/** The pattern as a tree. Knows what JavaScript knows; what it cannot read it throws. */
function parse(source) {
  const s = String(source);
  let i = 0, groups = 0;
  const alt = (deep) => {
    if (deep > 200) throw new Error('nested too deeply');
    const options = [[]];
    while (i < s.length && s[i] !== ')') { if (s[i] === '|') { i++; options.push([]); } else options.at(-1).push(quantified(deep)); }
    return options.length === 1 ? { t: 'seq', all: options[0] } : { t: 'alt', all: options.map((all) => ({ t: 'seq', all })) };
  };
  const quantified = (deep) => {
    const a = atom(deep), m = /^(?:([*+?])|\{(\d+)(,(\d*))?\})(\??)/.exec(s.slice(i, i + 24));
    if (!m) return a;
    i += m[0].length;
    const min = m[1] ? (m[1] === '+' ? 1 : 0) : Number(m[2]), max = m[1] ? (m[1] === '?' ? 1 : MANY) : m[3] === undefined ? min : m[4] ? Number(m[4]) : MANY;
    return { t: 'many', of: a, min, max, lazy: !!m[5] };
  };
  const atom = (deep) => {
    const c = s[i++];
    if (c === '(') {
      const m = /^\?(?:(<?[=!])|<([\w$]+)>|([a-z]*(?:-[a-z]*)?):)/.exec(s.slice(i, i + 80));
      const g = m ? (m[1] ? { t: 'look', behind: m[1][0] === '<', not: m[1].endsWith('!') } : m[2] ? { t: 'group', n: ++groups, name: m[2] } : { t: 'group' }) : { t: 'group', n: ++groups };
      if (m) i += m[0].length;
      g.of = alt(deep + 1);
      if (s[i++] !== ')') throw new Error('a ) is missing');
      return g;
    }
    if (c === '[') {
      const from = i, not = s[i] === '^';
      if (not) i++;
      const items = [];
      while (i < s.length && s[i] !== ']') {
        const one = piece();
        if (s[i] === '-' && s[i + 1] !== ']' && s[i + 1] !== undefined && one.t === 'char') { i++; const to = piece(); if (to.t === 'char') items.push({ t: 'range', from: one.c, to: to.c }); else items.push(one, { t: 'char', c: '-' }, to); } else items.push(one);
      }
      if (i >= s.length) throw new Error('a ] is missing');
      return { t: 'set', not, items, text: s.slice(from - 1, ++i) };
    }
    if (c === '.') return { t: 'any' };
    if (c === '^' || c === '$') return { t: 'edge', c };
    if (c === '\\') { i--; return piece(true); }
    const code = s.codePointAt(i - 1);
    if (code > 0xffff) i++;
    return { t: 'char', c: String.fromCodePoint(code) };
  };
  const piece = (outside) => { // one sign, outside or inside of [ ]
    if (s[i] !== '\\') { const c = String.fromCodePoint(s.codePointAt(i)); i += c.length; return { t: 'char', c }; }
    const m = /^\\(?:(u\{([\da-fA-F]+)\}|u([\da-fA-F]{4})|x([\da-fA-F]{2}))|(p|P)\{([^}]+)\}|k<([\w$]+)>|(\d+)|c([A-Za-z])|([^]))/u.exec(s.slice(i, i + 60));
    if (!m) throw new Error('it ends with a \\');
    i += m[0].length;
    if (m[1]) return { t: 'char', c: String.fromCodePoint(parseInt(m[2] || m[3] || m[4], 16)) };
    if (m[5]) return { t: 'kind', c: m[5], prop: m[6] };
    if (m[7]) return { t: 'back', to: m[7] };
    if (m[8]) return m[8] === '0' ? { t: 'char', c: '\0' } : outside ? { t: 'back', to: Number(m[8]) } : { t: 'char', c: m[8] };
    if (m[9]) return { t: 'char', c: String.fromCharCode(m[9].toUpperCase().charCodeAt(0) - 64) };
    const c = m[10];
    if (outside && (c === 'b' || c === 'B')) return { t: 'edge', c: `\\${c}` };
    if ('dDwWsS'.includes(c)) return { t: 'kind', c };
    return { t: 'char', c: { n: '\n', r: '\r', t: '\t', f: '\f', v: '\v', b: '\b' }[c] || c };
  };
  const tree = alt(0);
  if (i < s.length) throw new Error('a ) closes nothing');
  return { tree, groups };
}

// What signs an item can stand for, as 128 flags and one for all signs beyond them. Enough to see whether two can meet.
const flags = (f) => Array.from({ length: 129 }, (_, k) => f(k === 128 ? 'é' : String.fromCharCode(k), k));
const KIND = { d: flags((c) => /\d/.test(c)), w: flags((c) => /\w/.test(c)), s: flags((c) => /\s/.test(c)) };
const KINDS = (n) => (n.prop ? flags((c, k) => { try { return new RegExp(`\\${n.c}{${n.prop}}`, 'u').test(c) || k === 128; } catch { return true; } }) : /[A-Z]/.test(n.c) ? KIND[n.c.toLowerCase()].map((x, k) => !x || (k === 128 && n.c !== 'W')) : KIND[n.c].map((x, k) => x || (k === 128 && n.c === 's')));
const NONE = flags(() => false), either = (a, b) => a.map((x, k) => x || b[k]), meet = (a, b) => a.some((x, k) => x && b[k]);
const one = (c, low) => flags((x, k) => (k === 128 ? c.codePointAt(0) > 127 : x === c || (low && x.toLowerCase() === c.toLowerCase())));
function signs(n, low) { // every sign that can come up anywhere in it
  switch (n.t) {
    case 'char': return one(n.c, low);
    case 'any': return flags((c) => c !== '\n' && c !== '\r');
    case 'kind': return KINDS(n);
    case 'range': { const a = n.from.codePointAt(0), b = n.to.codePointAt(0); return flags((c, k) => (k === 128 ? b > 127 : (k >= a && k <= b) || (low && [c.toLowerCase(), c.toUpperCase()].some((x) => x.charCodeAt(0) >= a && x.charCodeAt(0) <= b)))); }
    case 'set': { const all = n.items.map((x) => signs(x, low)).reduce(either, NONE); return n.not ? all.map((x, k) => (k === 128 ? true : !x)) : all; }
    case 'seq': case 'alt': return n.all.map((x) => signs(x, low)).reduce(either, NONE);
    case 'group': return signs(n.of, low);
    case 'many': return n.max ? signs(n.of, low) : NONE;
    case 'back': return flags(() => true);
    default: return NONE;
  }
}
/** Whether it can stand for nothing at all. */
const empty = (n) => (n.t === 'seq' ? n.all.every(empty) : n.t === 'alt' ? n.all.some(empty) : n.t === 'group' ? empty(n.of) : n.t === 'many' ? n.min === 0 || empty(n.of) : n.t === 'look' || n.t === 'edge');
const plain = (n) => (n.t === 'group' ? plain(n.of) : n.t === 'seq' && n.all.length === 1 ? plain(n.all[0]) : n);

/** A loop in a loop in which the same signs can be shared out in many ways: each more sign doubles the time. */
function hangs(tree, low) {
  let found = '';
  const loops = (seq) => { // seq: what one round of the outer loop has to match, in a row
    for (let k = 0; k < seq.length; k++) {
      const n = plain(seq[k]);
      if (n.t === 'many' && n.max > 8) {
        const mine = signs(n.of, low);
        // All else in the round can be left out, or be made of the same signs: then nothing marks where a round ends.
        if (seq.every((x, j) => j === k || empty(x) || needs(x, mine))) return true;
      }
      if (n.t === 'seq' && seq.every((x, j) => j === k || empty(x)) && loops(n.all)) return true;
      if (n.t === 'alt' && seq.every((x, j) => j === k || empty(x)) && n.all.some((a) => loops(a.all))) return true;
    }
    return false;
  };
  const needs = (n, set) => { // whether it can be matched with signs of `set` only
    n = plain(n);
    if (empty(n)) return true;
    if (n.t === 'seq') return n.all.every((x) => needs(x, set));
    if (n.t === 'alt') return n.all.some((x) => needs(x, set));
    if (n.t === 'many') return needs(n.of, set);
    return n.t === 'back' ? false : meet(signs(n, low), set);
  };
  const same = (list) => list.some((a, x) => list.slice(x + 1).some((b) => { // two ways of a choice that can be the same text
    if (a.all.length !== b.all.length || !a.all.length) return false;
    const single = (n) => ['char', 'any', 'kind', 'set'].includes(plain(n).t);
    return a.all.every((n, k) => single(n) && single(b.all[k]) && meet(signs(n, low), signs(b.all[k], low)));
  }));
  const walk = (n) => {
    if (found) return;
    if (n.t === 'many' && n.max > 8) {
      const body = plain(n.of), rounds = body.t === 'seq' ? body.all : [body];
      if (body.t === 'alt' ? body.all.some((a) => loops(a.all)) : loops(rounds)) { found = 'loop'; return; }
      if (body.t === 'alt' && same(body.all)) { found = 'same'; return; }
    }
    for (const x of n.all || (n.of ? [n.of] : [])) walk(x);
  };
  walk(tree);
  return found;
}

const split = (re, given = '') => {
  if (re instanceof RegExp) return { source: re.source, flags: re.flags };
  const m = /^\/((?:[^/\\[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+)\/([a-z]*)$/i.exec(String(re).trim());
  return m ? { source: m[1], flags: m[2] } : { source: String(re), flags: given };
};
const MEND = [[/Unterminated group/, 'A ) is missing.'], [/Unmatched '\)'/, 'A ) closes nothing. Write \\) if the sign itself is meant.'], [/Unterminated character class/, 'A ] is missing. Write \\[ if the sign itself is meant.'], [/Nothing to repeat/, 'There is nothing before a *, + or ? that could be repeated. Write \\*, \\+ or \\? if the sign itself is meant.'], [/Range out of order/, 'A range in [ ] runs backwards, as in [z-a].'], [/numbers out of order/, 'In {n,m} the smaller number comes first.'], [/\\ at end/, 'It ends with a single \\. Write \\\\ for the sign itself.'], [/Invalid capture group name/, 'A name for a group is a word: (?<year>…).'], [/Duplicate capture group/, 'Two groups have the same name.'], [/Invalid named reference/, 'It refers to a group that does not exist.'], [/Invalid (property name|escape)/, 'With the flag u only known escapes are allowed; take the \\ away from letters that need none.'], [/Lone quantifier/, 'With the flag u a { or } has to be written as \\{ or \\}.'], [/Invalid group/, 'After (? something follows that JavaScript does not know. There are (?:…), (?=…), (?!…), (?<=…), (?<!…) and (?<name>…).']];

/** @param re a RegExp, '/…/flags' or the bare pattern  @param opts { flags, language: 'js' | 'python' | 'dotnet' | 'go' }  @returns ['what is wrong'] */
function check(re, { flags: given = '', language = 'js' } = {}) {
  const { source, flags: f } = split(re, given), out = [], js = /^js|javascript|typescript/i.test(language);
  if (!js) { out.push(...foreign(source, language)); if (/\(\?P[<=]|\(\?>|\(\?#|\[\[:|\\[AzZG]|\(\?\(|[*+?}]\+/.test(source)) return out; } else {
    const odd = [...f].find((c, i) => !'dgimsuvy'.includes(c) || f.indexOf(c) !== i);
    if (odd) out.push('dgimsuvy'.includes(odd) ? `The flag ${odd} is there twice.` : `There is no flag “${odd}” in JavaScript. There are g, i, m, s, u, v, y and d.${odd === 'x' ? ' Notes and spaces in a pattern are not possible.' : ''}`);
    if (f.includes('u') && f.includes('v')) out.push('The flags u and v cannot stand together.');
    if (/\(\?P</.test(source)) out.push('(?P<name>…) is Python. JavaScript writes (?<name>…).');
    else if (/\(\?P=/.test(source)) out.push('(?P=name) is Python. JavaScript writes \\k<name>.');
    else if (/^\(\?[imsx]+\)/.test(source)) out.push(`(?${/^\(\?([a-z]+)/.exec(source)[1]}) at the start is for other languages. In JavaScript give the flag after the pattern: /…/${/^\(\?([a-z]+)/.exec(source)[1].replace('x', '')}.`);
    else if (/\(\?>/.test(source)) out.push('(?>…) does not exist in JavaScript.');
    else {
      if (!out.length) try { new RegExp(source, f); } catch (e) { out.push(MEND.find(([r]) => r.test(e.message))?.[1] || e.message.replace(/^Invalid regular expression: /, '')); }
      if (!out.length && /(^|[^\\])(\\\\)*\\[AZz](?![\w])/.test(source) && !/[uv]/.test(f)) out.push('\\A and \\Z are not known in JavaScript; they would only mean the letters. Write ^ and $.');
      if (/\[\[:\w+:\]/.test(source)) out.push('[[:alpha:]] and the like are not known in JavaScript. Write [a-zA-Z] or \\p{L} with the flag u.');
    }
  }
  if (out.length) return out;
  if (/^go$/i.test(language)) return out; // it never goes back, so it cannot hang
  let read;
  try { read = parse(source); } catch { return out; }
  const h = hangs(read.tree, f.includes('i'));
  if (h) out.push(h === 'same' ? 'It can hang: in a repeated choice two ways fit the same text, as in (a|a)*. Leave one out, or put the signs into one [ ].' : 'It can hang on a text that nearly fits: a repetition stands inside a repetition, as in (a+)+, with nothing that tells where one ends. Take one of the two away, or put a sign between them that the inner one cannot be.');
  return out;
}

/** What another language would not understand in the pattern. */
function foreign(source, language) {
  const out = [], s = source, l = String(language).toLowerCase();
  if (/^py/.test(l)) {
    if (/\(\?<[A-Za-z_]\w*>/.test(s)) out.push('Python names a group with (?P<name>…).');
    if (/\\k<\w+>/.test(s)) out.push('Python refers to a group with (?P=name).');
    if (/\\p\{/i.test(s)) out.push('Python’s re does not know \\p{…}. Use \\w, or the package regex.');
    if (/\\u\{/.test(s)) out.push('Python writes \\U0001F600 and not \\u{…}.');
    const b = /\(\?<[=!]((?:[^()\\]|\\.)*)\)/.exec(s);
    if (b && (/(^|[^\\])[*+]|(^|[^\\])\?|\{\d+,\d*\}/.test(b[1]) || new Set(b[1].split('|').map((x) => x.replace(/\\./g, 'x').replace(/\[[^\]]*\]/g, 'x').length)).size > 1)) out.push('In Python what stands in (?<=…) needs a fixed length.');
  } else if (/^(go|golang|re2|rust)$/.test(l)) {
    if (/\(\?<?[=!]/.test(s)) out.push(`${/rust/.test(l) ? 'Rust' : 'Go'} has no (?=…), (?!…), (?<=…) or (?<!…). Capture the part and look at it in the code.`);
    if (/\\[1-9]|\\k</.test(s.replace(/\\\\/g, ''))) out.push(`${/rust/.test(l) ? 'Rust' : 'Go'} cannot refer back to a group.`);
  } else if (/^(\.?net|dotnet|c#|csharp)$/.test(l)) {
    if (/\(\?P</.test(s)) out.push('.NET names a group with (?<name>…).');
    if (/\\u\{/.test(s)) out.push('.NET has no \\u{…}. Write \\uXXXX.');
    if (/\\d/.test(s)) out.push('In .NET \\d also stands for digits of other scripts. Write [0-9] if only those are meant.');
  }
  return out;
}

const quote = (s) => `“${s.replace(/\n/g, '\\n').replace(/\t/g, '\\t')}”`, NAME = { ' ': 'a space', '\n': 'a line break', '\t': 'a tab', '-': 'a hyphen', '.': 'a dot', ',': 'a comma', '/': 'a slash', '\\': 'a backslash', '"': 'a quote', '\r': 'a carriage return', '_': 'an underscore', ':': 'a colon', '@': 'an @' };
const KINDWORD = { d: ['a digit', 'digits'], w: ['a letter, digit or _', 'letters, digits or _'], s: ['a space', 'spaces'], D: ['anything but a digit', 'signs that are no digits'], W: ['a sign that is no letter, digit or _', 'signs that are no letters, digits or _'], S: ['anything but a space', 'signs that are no spaces'] };
/** The pattern in plain words. */
function say(re, given = '') {
  const { source, flags: f } = split(re, given), { tree } = parse(source);
  const count = (n) => (n.min === 0 && n.max === 1 ? '' : n.min === 0 && n.max === MANY ? 'any number of' : n.max === MANY ? (n.min === 1 ? 'one or more' : `${n.min} or more`) : n.min === n.max ? `exactly ${n.min}` : `${n.min} to ${n.max}`);
  const setWords = (n) => {
    const w = n.items.map((x) => (x.t === 'range' ? ({ az: 'a small letter', AZ: 'a capital letter', '09': 'a digit' }[x.from + x.to] || `${x.from} to ${x.to}`) : x.t === 'kind' ? word(x) : NAME[x.c] || quote(x.c)));
    let l = [...new Set(w)];
    if (l.includes('a small letter') && l.includes('a capital letter')) l = ['a letter', ...l.filter((x) => !/small|capital/.test(x))];
    return n.not ? `anything but ${l.join(' or ')}` : l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l.at(-1)}` : l[0] || 'nothing';
  };
  const word = (n, more) => {
    switch (n.t) {
      case 'char': return NAME[n.c] || quote(n.c);
      case 'any': return more ? 'signs of any kind' : 'any sign';
      case 'kind': return n.prop ? `${n.c === 'P' ? 'a sign that is not of the kind' : 'a sign of the kind'} ${n.prop}` : KINDWORD[n.c][more ? 1 : 0];
      case 'set': return setWords(n);
      case 'edge': return { '^': f.includes('m') ? 'the start of a line' : 'the start', $: f.includes('m') ? 'the end of a line' : 'the end', '\\b': 'the edge of a word', '\\B': 'no edge of a word' }[n.c];
      case 'back': return typeof n.to === 'number' ? `the same as in group ${n.to} again` : `the same as in “${n.to}” again`;
      case 'look': return `${n.behind ? (n.not ? 'not after' : 'only after') : n.not ? 'not followed by' : 'only if followed by'} ${word(n.of)}`;
      case 'group': return n.name ? `${word(n.of)} (kept as “${n.name}”)` : n.n && n.of.t !== 'alt' ? `${word(n.of)} (kept as group ${n.n})` : word(n.of);
      case 'alt': return `either ${n.all.map((x) => word(x) || 'nothing').join(' or ')}`;
      case 'many': { const c = count(n), of = plain(n.of), single = ['char', 'any', 'kind', 'set'].includes(of.t); const w = single ? word(of, true) : `(${word(n.of)})`; return !c ? `perhaps ${word(n.of)}` : single && of.t !== 'kind' && of.t !== 'any' ? `${c} times ${word(of)}`.replace(/^(any number of|one or more|\d+ or more|exactly \d+|\d+ to \d+) times/, (_, x) => ({ 'any number of': 'any number of times', 'one or more': 'once or more' }[x] || `${x} times`)) : single ? `${c} ${w}` : `${c === 'one or more' ? 'once or more' : c === 'any number of' ? 'any number of times' : `${c} times`} ${w}`; }
      case 'seq': {
        const parts = [];
        let run = '';
        const flush = () => { if (run) parts.push(run.length === 1 ? NAME[run] || quote(run) : quote(run)); run = ''; };
        for (const x of n.all) { if (x.t === 'char') run += x.c; else { flush(); parts.push(word(x)); } }
        flush();
        return parts.join(', then ');
      }
      default: return '';
    }
  };
  const all = tree.t === 'seq' ? tree.all : [], whole = all[0]?.c === '^' && all.at(-1)?.c === '$' && all.length > 1 && all[0].t === 'edge' && all.at(-1).t === 'edge' && !f.includes('m');
  const text = whole ? `The whole text is ${word({ t: 'seq', all: all.slice(1, -1) }) || 'empty'}` : `Finds ${word(tree) || 'nothing'}`;
  return `${text}.${f.includes('i') ? ' Big and small letters are the same.' : ''}`;
}

/** Tries it on examples, with a limit in time. @returns { ok, wrong: ['“x” should fit, but does not'] } */
function proves(re, { yes = [], no = [], flags: given = '' } = {}) {
  const { source, flags: f } = split(re, given), wrong = [];
  let box;
  try { new RegExp(source, f); box = vm.createContext(Object.create(null)); } catch (e) { return { ok: false, wrong: [`It cannot be read: ${e.message}`] }; }
  const run = (text) => { try { box.input = [source, f.replace(/[gy]/g, ''), String(text)]; return vm.runInContext('new RegExp(input[0], input[1]).test(input[2])', box, { timeout: 250 }); } catch { return null; } };
  for (const [list, want] of [[yes, true], [no, false]]) for (const t of list) {
    const got = run(t);
    if (got === null) wrong.push(`${quote(String(t).slice(0, 60))} takes too long: the pattern hangs.`);
    else if (got !== want) wrong.push(`${quote(String(t).slice(0, 60))} ${want ? 'should fit, but does not' : 'should not fit, but does'}.`);
  }
  return { ok: !wrong.length, wrong };
}

module.exports = { parse, check, say, proves, hangs: (re, f) => { const x = split(re, f); return hangs(parse(x.source).tree, x.flags.includes('i')); } };
