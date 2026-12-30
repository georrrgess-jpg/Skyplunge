'use strict';
// Maths as it is spoken to exact LaTeX, on the PC and without a model: "integral from zero to pi of sine x squared" becomes
// \int_0^{\pi} \sin\left(x^2\right)\,dx. What is not understood to the last word is null, never a guess. Where people
// mean different things by the same words, the usual reading is taken, `sure` is false, and a note says how the other one is said.
//
//   toLatex(spoken) => { latex, sure, notes: ['…'], name } | null        FAMOUS: [[words, latex, name]]
const { reaction } = require('./reaction');
const { famous, FAMOUS } = require('./famous');

// --- words to signs. The longest come first; what stands behind @ is one token ---
const PHRASES = [
  ["(?:is )?(?:less|smaller) than or equal(?:s)?(?: to)?|(?:is )?at most|<=|≤", '@le'], ["(?:is )?(?:greater|larger|bigger|more) than or equal(?:s)?(?: to)?|(?:is )?at least|>=|≥", '@ge'],
  ['(?:is )?much (?:less|smaller) than', '@ll'], ['(?:is )?much (?:greater|larger|bigger) than', '@gg'], ['(?:is )?(?:less|smaller) than|<', '@lt'], ['(?:is )?(?:greater|larger|bigger|more) than|>', '@gt'],
  ["(?:is )?(?:not equal(?: to)?|unequal to)|does not equal|doesn't equal|isn't equal to|!=|≠", '@ne'], ['(?:is )?(?:approximately|roughly|about|nearly) equal to|(?:is )?approximately|equals approximately|≈', '@approx'],
  ['(?:is )?identical(?:ly equal)? to|≡', '@equiv'], ['(?:is )?congruent to', '@equiv'], ['(?:is )?(?:directly )?proportional to|varies (?:directly )?(?:as|with)|∝', '@propto'], ['(?:is )?defined (?:as|to be)|:=', '@def'], ['(?:is )?equal to|equals?|=', '@eq'],
  ['if and only if|(?:is )?equivalent to|iff|⇔', '@iff'], ['implies(?: that)?|⇒', '@implies'], ['maps to', '@mapsto'],
  ['(?:is )?(?:not in|not (?:an? )?(?:element|member) of)|∉', '@notin'], ['(?:is )?(?:an? )?(?:element|member) of|∈|belongs to|is in', '@in'], ['(?:is )?(?:a )?proper subset of|⊂', '@psub'], ['(?:is )?(?:a )?subset of(?: or equal to)?|⊆', '@sub'], ['(?:is )?(?:a )?superset of|⊇', '@sup'],
  ['(?:is )?perpendicular to|(?:is )?orthogonal to', '@perp'], ['(?:is )?parallel to', '@par'], ['(?:is )?distributed as|follows', '@sim'],
  ['(?:the )?empty set|∅', '@empty'], ['(?:the )?(?:set of )?(?:all )?(?:real numbers|reals)|ℝ', '@R'], ['(?:the )?(?:set of )?(?:all )?natural numbers|(?:the )?naturals', '@N'], ['(?:the )?(?:set of )?(?:all )?integers', '@Z'], ['(?:the )?(?:set of )?(?:all )?rational numbers|(?:the )?rationals', '@Q'], ['(?:the )?(?:set of )?(?:all )?complex numbers', '@C'],
  ['the set (?:of |containing )?all|the set of', '@set'], ['such that|so that', '@st'],
  ['for (?:all|every|each|any)|∀', '@forall'], ['there does not exist(?: any| an?)?|there is no|there exists no', '@nexists'], ['there exists? exactly one|there is exactly one|there exists a unique', '@unique'], ['there exists?(?: an?| some)?|there is(?: an?| some)?|∃', '@exists'],
  ['h ?bar|ℏ', '@hbar'], ['dot dot dot|and so on(?: until| up to)?|…|\\.\\.\\.|ellipsis', '@dots'],
  ['plus or minus|plus minus|\\+/-|±', '@pm'], ['minus or plus|∓', '@mp'],
  ['(?:raised )?to the power(?: of)?|raised to(?: the)?|to the|\\^|\\*\\*', '@to'], ['divided by|÷|/|on top of', '@over'], ['over', '@over'], ['multiplied by|times|×|\\*', '@times'], ['dot(?:ted (?:with|into))?(?: product(?: with)?)?|·|⋅', '@dot'], ['cross(?:ed with)?(?: product(?: with)?)?', '@cross'], ['tensor(?: product(?: with)?)?', '@otimes'], ['convolved with', '@conv'],
  ['(?:the )?(?:closed|contour|line) integral|∮', '@oint'], ['(?:the )?double integral|∬', '@iint'], ['(?:the )?triple integral|∭', '@iiint'], ['(?:the )?integral|integrate|∫', '@int'],
  ['(?:the )?(?:sum|summation)|∑', '@sum'], ['(?:the )?product(?= (?:from|over|of|as))|∏', '@prod'], ['(?:the )?limit|lim', '@lim'], ['(?:the )?(?:supremum|sup)', '@supr'], ['(?:the )?(?:infimum|inf)(?! ?inity)', '@infi'], ['(?:the )?maximum', '@max'], ['(?:the )?minimum', '@min'],
  ['approaches|goes to|tends to|→', '@goes'], ['with respect to', '@wrt'],
  ['(?:end|close)(?: of)?(?: the)? (?:quantity|root|fraction|numerator|denominator|integral|sum|exponent)', '@end'],
  ['(?:the )?cube(?:d)? root(?: of)?|∛', '@cbrt'], ['(?:the )?(fourth|fifth|sixth|seventh|eighth|n ?th|k ?th) root(?: of)?', '@root $1'], ['(?:the )?square root(?: of)?|(?:the )?root of|√', '@sqrt'],
  ['(?:the )?absolute value(?: of)?|(?:the )?modulus of|(?:the )?magnitude of', '@abs'], ['(?:the )?(?:l ?(1|one|2|two|p|infinity) |(euclidean ))?norm(?: of)?', (m, a, b) => `@norm ${a ? { 1: '1', one: '1', 2: '2', two: '2', p: 'p', infinity: 'infinity' }[a] : b ? '2' : '@none'}`],
  ['(?:the )?floor(?: of)?', '@floor'], ['(?:the )?ceiling(?: of)?', '@ceil'],
  ['(?:the )?(?:quantity|expression)|\\(|(?:open|left) (?:round )?(?:parenthesis|parentheses|paren|bracket)', (m) => (/quantity|expression/.test(m) ? '@qty' : '@open')], ['\\)|(?:close|right|end)(?: of)?(?: the)? (?:parenthesis|parentheses|parens?|brackets?)', '@close'],
  ['all (?:of (?:that|this|it) )?@over', '@allover'], ['(?:the )?whole thing @over', '@allover'], ['(?:all|the whole thing) @to', '@allto'], ['(?:all|the whole thing|quantity|@qty) squared', '@allsq'], ['(?:all|the whole thing|quantity|@qty) cubed', '@allcu'],
  ['(?:the )?(?:(second|third) )?(?:(partial) )?derivative(?: of)?', (m, n, p) => `${p ? '@pder' : '@der'} ${{ second: 2, third: 3 }[n] || 1}`],
  ['(?:the )?gradient(?: of)?|grad|nabla|del|∇', '@grad'], ['(?:the )?divergence(?: of)?|div', '@div'], ['(?:the )?curl(?: of)?', '@curl'], ['(?:the )?laplacian(?: of)?', '@lap'], ['partial|∂', '@partial'],
  ['(?:the )?(?:expected value|expectation)(?: of)?', '@E'], ['(?:the )?variance(?: of)?', '@Var'], ['(?:the )?covariance(?: of)?', '@Cov'], ['(?:the )?probability(?: (?:of|that))?', '@Pr'],
  ['(?:the )?determinant(?: of)?|det', '@det'], ['(?:the )?trace(?: of)?', '@tr'], ['(?:the )?rank(?: of)?', '@rank'], ['(?:the )?transpose of', '@transof'], ['(?:the )?inverse of', '@invof'], ['(?:the )?square of', '@sqof'], ['(?:the )?cube of', '@cuof'],
  ['transposed?', '@trans'], ['(?:complex )?conjugate', '@conj'], ['(?:the )?complement', '@comp'], ['(?:the )?(\\w+) by (\\w+) identity matrix', '@ident $1'], ['(?:the )?identity matrix', '@ident @none'],
  ['(?:the |an? )?(?:(\\w+) by (\\w+) )?matrix(?: with(?: the)? rows?| with(?: the)? entries| of)?', (m, a, b) => `@matrix ${a || '@none'} ${b || '@none'}`], ['(?:the |an? )?(column|row) vector(?: with(?: the)? entries| of)?', '@$1vec'], ['(?:the )?vector', '@vec'], ['(?:next|new|and then|then the|second|third|last|and(?= row)) ?row|semicolon|;', '@row'],
  ['squared|²', '@sq'], ['cubed|³', '@cu'], ['factorial|!', '@fact'], ['choose', '@choose'], ['subscript|sub|_', '@subs'], ['superscript', '@to'], ['double prime|prime prime', '@prime2'], ['triple prime', '@prime3'], ["primes?|'", '@prime'], ['hat', '@hat'], ['bar', '@bar'], ['tilde', '@tilde'], ['double dot', '@ddot'],
  ['union|∪', '@cup'], ['intersect(?:ion|ed with)?(?: with)?|∩', '@cap'], ['set minus|without', '@setminus'], ['given(?: that)?', '@given'], ['mod(?:ulo)?', '@mod'], ['infinity|∞', '@inf'], ['percent|%', '@pct'], ['degrees?|°', '@deg'], ['comma|,', '@comma'],
  ['plus|\\+', '@plus'], ['minus|negative|−|–|-', '@minus'],
  ['inverse (sine|cosine|tangent|sin|cos|tan)|arc ?(sine|cosine|tangent|sin|cos|tan)', (m, a, b) => `arc${(a || b).slice(0, 3)}`], ['hyperbolic (sine|cosine|tangent)', (m, a) => `${a.slice(0, 3)}h`], ['is', '@eq'],
  ['(?:the )?natural log(?:arithm)?(?: of)?', 'ln'], ['logarithm', 'log'], ['log(?:arithm)? (?:to (?:the )?)?base', 'log @base'],
].map(([re, to]) => [new RegExp(/^[\w(\\[?]/.test(re) ? `(?<![\\w@\\\\])(?:${re})(?![\\w])` : re, 'gi'), to]);
// A sign needs no space around it, a word does: the ones made of signs alone are found anywhere.
const BARE = [['<=', '≤', '@le'], ['>=', '≥', '@ge'], ['!=', '≠', '@ne'], ['+/-', '±', '@pm'], ['=', '=', '@eq'], ['<', '<', '@lt'], ['>', '>', '@gt'], ['+', '+', '@plus'], ['−', '–', '@minus'], ['**', '^', '@to'], ['*', '×', '@times'], ['/', '÷', '@over'], ['(', '(', '@open'], [')', ')', '@close'], ['²', '²', '@sq'], ['³', '³', '@cu'], ['!', '!', '@fact'], ['∞', '∞', '@inf'], ['π', 'π', 'pi'], ['θ', 'θ', 'theta'], ['∫', '∫', '@int'], ['√', '√', '@sqrt'], ['≈', '≈', '@approx'], ['→', '→', '@goes'], [',', ',', '@comma'], ['∂', '∂', '@partial'], ['·', '⋅', '@dot'], ['∈', '∈', '@in'], ['∀', '∀', '@forall'], ['∃', '∃', '@exists'], ['∇', '∇', '@grad']];

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const ORD = { half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4, fourth: 4, fourths: 4, fifth: 5, fifths: 5, sixth: 6, sixths: 6, seventh: 7, sevenths: 7, eighth: 8, eighths: 8, ninth: 9, ninths: 9, tenth: 10, tenths: 10 };
const POWERS = { second: '2', third: '3', fourth: '4', fifth: '5', sixth: '6', seventh: '7', eighth: '8', ninth: '9', tenth: '10', nth: 'n', kth: 'k', mth: 'm' };
const GREEK = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi rho sigma tau upsilon phi chi psi omega pi'.split(' ');
const BIG = new Set('gamma delta theta lambda xi pi sigma upsilon phi psi omega'.split(' '));
const FUNCS = { sine: '\\sin', sin: '\\sin', cosine: '\\cos', cos: '\\cos', cosign: '\\cos', tangent: '\\tan', tan: '\\tan', secant: '\\sec', sec: '\\sec', cosecant: '\\csc', csc: '\\csc', cotangent: '\\cot', cot: '\\cot', arcsin: '\\arcsin', arccos: '\\arccos', arctan: '\\arctan', sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', cosinus: '\\cos', sinus: '\\sin', cosineh: '\\cosh', ln: '\\ln', log: '\\log', exp: '\\exp', cosh_: '\\cosh' };
const RELS = { '@eq': '=', '@ne': '\\neq', '@lt': '<', '@gt': '>', '@le': '\\leq', '@ge': '\\geq', '@ll': '\\ll', '@gg': '\\gg', '@approx': '\\approx', '@equiv': '\\equiv', '@propto': '\\propto', '@def': ':=', '@in': '\\in', '@notin': '\\notin', '@psub': '\\subset', '@sub': '\\subseteq', '@sup': '\\supseteq', '@perp': '\\perp', '@par': '\\parallel', '@sim': '\\sim', '@goes': '\\to', '@mapsto': '\\mapsto', in: '\\in' };

function numbers(words) {
  const out = [];
  for (let i = 0; i < words.length; i++) {
    if (words[i] === 'oh' && /^\d*$|point/.test(words[i - 1] || 'x')) words[i] = 'zero';
    let w = words[i], v = ONES.indexOf(w);
    if (v < 0 && TENS.includes(w)) { v = (TENS.indexOf(w) + 2) * 10; const n = ONES.indexOf(words[i + 1]); if (n > 0 && n < 10) { v += n; i++; } }
    if (v >= 0 && words[i + 1] === 'hundred') { v *= 100; i++; if (words[i + 1] === 'and' && (ONES.includes(words[i + 2]) || TENS.includes(words[i + 2]))) i++; const t = TENS.indexOf(words[i + 1]); if (t >= 0) { v += (t + 2) * 10; i++; } const n = ONES.indexOf(words[i + 1]); if (n > 0 && (t < 0 || n < 10)) { v += n; i++; } }
    if (v >= 0 && words[i + 1] === 'thousand') { v *= 1000; i++; const rest = numbers(words.slice(i + 1, i + 6).filter((_, k, all) => all.slice(0, k + 1).every((x) => ONES.includes(x) || TENS.includes(x) || x === 'hundred' || x === 'and'))); if (/^\d{1,3}$/.test(rest[0] || '') && rest.length === 1) { v += Number(rest[0]); while (words[i + 1] && (ONES.includes(words[i + 1]) || TENS.includes(words[i + 1]) || words[i + 1] === 'hundred' || (words[i + 1] === 'and' && ONES.concat(TENS).includes(words[i + 2])))) i++; } }
    w = v >= 0 ? String(v) : w;
    if (/^\d+$/.test(w) && words[i + 1] === 'point' && (words[i + 2] === 'oh' || ONES.slice(0, 10).includes(words[i + 2]) || /^\d+$/.test(words[i + 2] || ''))) {
      let after = '';
      for (let k = i + 2; words[k]; k++) { if (words[k] === 'oh') words[k] = 'zero'; else if (!ONES.includes(words[k])) break; }
      for (i += 2; i < words.length && (ONES.slice(0, 10).includes(words[i]) || /^\d$/.test(words[i]) || (!after && /^\d+$/.test(words[i]))); i++) after += ONES.includes(words[i]) ? ONES.indexOf(words[i]) : words[i];
      i--;
      w += `.${after}`;
    }
    out.push(w);
  }
  return out;
}

/** The tokens of what was said, or null when a word is not known. */
function tokens(text) {
  let s = ` ${String(text).normalize('NFC').replace(/[’‘]/g, "'").replace(/[?!]?\s*$/, '').replace(/(?<=\w)\.(?=\s|$)/g, ' ')} `;
  s = s.replace(/\b[A-Za-z]{2,}\b/g, (w) => (/^(?:d[A-Z]|[A-Z]{2,})$/.test(w) && w.length === 2 && /^d/.test(w) ? w : w.toLowerCase()));
  s = s.replace(/^\s*(?:(?:please|write|type|insert|add|put|give me|show me|down|can you|could you|bob|here is|latex(?: for)?|in latex)[\s,:]+)*(?:(?:the|an?|this)\s+(?:equation|formula|expression)(?:\s+(?:for|of|that says))?[\s:]+|(?:equation|formula|expression)[\s:]+)?/i, ' ').replace(/\s+(?:please|in latex|as latex)\s*$/i, ' ');
  s = s.replace(/(\d)(?=[a-z]\b)/gi, '$1 ').replace(/\bpie\b/g, 'pi').replace(/\b(?:epsilon)\b/g, 'epsilon');
  s = s.replace(/\bd([a-ikl-zA-IKL-Z])\b(?=\s*(?:\/|over|d|$|and|with|equals|=|plus|minus|squared|by|\)))/g, 'd $1').replace(/\bd(x|y|t|z|u|v|r|s)\b/g, 'd $1').replace(/\bd theta\b/g, 'd theta');
  for (const [a, b, to] of BARE) s = s.split(a).join(` ${to} `).split(b).join(` ${to} `);
  s = s.replace(/(?<=\w)-(?=\w)/g, ' ').replace(/ - /g, ' @minus ').replace(/ -(?=\w)/g, ' @minus ');
  for (const [re, to] of PHRASES) s = s.replace(re, typeof to === 'string' ? ` ${to} ` : (...m) => ` ${to(...m)} `).replace(/ {2,}/g, ' ');
  let words = numbers(s.trim().split(/\s+/).filter(Boolean));
  const single = words.filter((w) => /^[A-Za-z]$/.test(w));
  // The first letter of a sentence is a capital by habit, and some programs write every single letter as one.
  if (single.length > 1 && single.every((w) => /[A-Z]/.test(w)) && single.some((w) => /[XYZ]/.test(w)) && !words.some((w) => /^@(?:E|Var|Cov|Pr|cup|cap|trans|det|given)$/.test(w))) words = words.map((w) => (/^[A-Z]$/.test(w) ? w.toLowerCase() : w));
  else if (/^[A-Z]$/.test(words[0]) && (/[XYZN]/.test(words[0]) ? !words.some((w) => /^@(?:sim|cup|cap|trans)$/.test(w)) : words.slice(1).includes(words[0].toLowerCase()) && !words.slice(1).includes(words[0]))) words[0] = words[0].toLowerCase();
  return words.filter((w) => w !== 'the' && w !== '@end-of');
}

// --- the grammar ---
const tight = (a, b) => (!a ? b : !b ? a : /\\[A-Za-z]+$/.test(a) && /^[A-Za-z]/.test(b) ? `${a} ${b}` : a + b);
const one = (s) => (/^[A-Za-z0-9]$/.test(s) ? s : `{${s}}`);
const bare = (n) => (n.group && n.t === paren(n.group) ? n.group.t : n.t); // brackets that a line or a root makes needless
const paren = (n) => `\\left(${n.t}\\right)`;
const simple = (n) => ['atom', 'num'].includes(n.k);
const NO = Symbol('not understood');

class Parser {
  constructor(words) { this.w = words; this.i = 0; this.notes = []; this.inside = []; }
  get now() { return this.w[this.i]; }
  peek(n = 1) { return this.w[this.i + n]; }
  take(...of) { return of.includes(this.now) ? this.w[this.i++] : null; }
  need(...of) { const got = this.take(...of); if (!got) throw NO; return got; }
  note(text) { if (!this.notes.includes(text)) this.notes.push(text); }
  /** Parses with something that ends it, such as "to" for a lower bound. */
  within(flag, go) { this.inside.push(flag); try { return go(); } finally { this.inside.pop(); } }
  has(flag) { return this.inside.at(-1) === flag; }
  maybe(go) { const at = this.i, n = this.notes.length; try { return go(); } catch (e) { if (e !== NO) throw e; this.i = at; this.notes.length = n; return null; } }

  all() {
    const out = [this.statement()], says = (x) => /[=<>]|\\(?:neq|leq|geq|in|to|approx|equiv|sub|sup|forall|exists|propto|sim|perp|parallel|ll|gg)\b/.test(x);
    let link;
    while ((link = this.take('@implies', '@iff', '@comma', '@st', 'and', 'or', 'where', 'then', 'if', 'with'))) {
      if (['and', 'or', 'where', 'with'].includes(link) && !says(out.at(-1))) throw NO; // "two and two" is no formula
      const to = { '@implies': ' \\implies ', '@iff': ' \\iff ', '@comma': ',\\; ', '@st': ' \\text{ such that } ' }[link] || (link === 'then' ? `${out[0].startsWith('\\text{if }') ? ' \\text{ then } ' : ' \\implies '}` : ` \\text{ ${link} } `);
      if (link === '@comma') { const more = this.take('and', 'where', 'then', 'or', '@implies', '@forall'); if (more === '@forall') this.i--; else if (more && more !== '@implies') { out.push(`,\\; \\text{${more} } `, this.statement()); continue; } }
      out.push(to, this.statement());
    }
    if (this.i < this.w.length) throw NO;
    return out.join('');
  }

  statement() {
    if (this.take('if')) return `\\text{if } ${this.statement()}`;
    const q = this.take('@forall', '@exists', '@nexists', '@unique');
    if (q) {
      const sign = { '@forall': '\\forall ', '@exists': '\\exists ', '@nexists': '\\nexists ', '@unique': '\\exists! ' }[q], first = this.relation();
      if (this.take('@comma')) return `${sign}${first},\\; ${this.statement()}`;
      if (this.take('@st')) return `${sign}${first} : ${this.statement()}`;
      if (['@forall', '@exists', '@nexists', '@unique'].includes(this.now)) return `${sign}${first}\\; ${this.statement()}`;
      if (this.i < this.w.length && q === '@forall') { const rest = this.maybe(() => this.statement()); if (rest) return `${sign}${first} :\\; ${rest}`; }
      return `${sign}${first}`;
    }
    let s = this.relation();
    if (this.now === '@forall') s += `\\quad ${this.statement()}`;
    return s;
  }

  relation() {
    let left = this.expr().t;
    for (;;) {
      if (RELS[this.now] && (this.now !== 'in' || /^(?:[A-Z]|@[RNZQC]|@set|@open)$/.test(this.peek() || ''))) {
        const op = this.w[this.i++], right = op === '@equiv' ? this.within('equiv', () => this.expr()).t : this.expr().t;
        left += ` ${RELS[op]} ${right}`;
        if (this.now === '@mod') { this.i++; left += ` \\pmod{${this.expr().t}}`; }
      } else return left;
    }
  }

  /** Sums. What came so far can still be put over something: "… all over two a". */
  expr() {
    let node = this.sum();
    for (;;) {
      if (this.now === '@allover' && !this.has('root') && !this.has('fn')) {
        this.i++;
        const d = this.sum();
        if (d.k === 'sum') this.note('Everything after “all over” went below the line. If only the first part belongs there, say “end fraction” after it.');
        this.take('@end');
        node = { t: `\\frac{${node.t}}{${d.t}}`, k: 'frac' };
        while (['@plus', '@minus'].includes(this.now)) node = this.sum(node);
      } else if (this.now === '@allto' && !this.has('root')) {
        this.i++;
        node = this.raise(node, this.exponent({ t: '' }));
      } else if ((this.now === '@allsq' || this.now === '@allcu') && !this.has('root')) {
        node = { t: `${simple(node) ? node.t : paren(node)}^${this.now === '@allsq' ? 2 : 3}`, k: 'pow' };
        this.i++;
        if (['@plus', '@minus', '@pm'].includes(this.now)) node = this.sum(node);
      } else return node;
    }
  }

  sum(first = null) {
    let left = first || this.signed();
    let op;
    while ((op = this.now) && ['@plus', '@minus', '@pm', '@mp', '@cup', '@cap', '@setminus'].includes(op)) {
      if (this.has('mag') && ['@norm', '@abs'].includes(this.peek())) break;
      if (this.has('root') && this.peek() && ['@sqrt', '@cbrt', '@root'].includes(this.peek())) break;
      if (op === '@plus' && /^c$/i.test(this.peek() || '') && this.i + 2 === this.w.length && this.inside.length && this.w.includes('@int')) break; // the constant of an integral
      this.i++;
      if (this.take('@dots')) { left = { t: `${left.t} ${{ '@plus': '+', '@minus': '-' }[op] || op} \\cdots`, k: 'sum' }; continue; }
      const right = this.now === '@minus' ? { t: `\\left(${this.signed().t}\\right)`, k: 'atom' } : this.term();
      const sign = { '@plus': '+', '@minus': '-', '@pm': '\\pm', '@mp': '\\mp', '@cup': '\\cup', '@cap': '\\cap', '@setminus': '\\setminus' }[op];
      left = { t: `${left.t} ${sign} ${right.t}`, k: 'sum', last: right, before: left.t, sign, parts: (left.parts || 1) + 1 };
    }
    return left;
  }

  signed() {
    const s = this.take('@minus', '@plus', '@pm');
    if (!s) return this.term();
    if (this.now === '@inf' && s !== '@pm') { this.i++; return { t: `${s === '@minus' ? '-' : '+'}\\infty`, k: 'sum' }; }
    const r = this.term();
    return { t: `${{ '@minus': '-', '@plus': '+', '@pm': '\\pm ' }[s]}${r.t}`, k: 'sum', neg: true };
  }

  /** Products and fractions. */
  term() {
    let left = this.chain(), op;
    while ((op = this.now) && ['@over', '@times', '@dot', '@cross', '@otimes', '@conv', '@mod'].includes(op)) {
      if ((this.has('mag') && (op === '@times' || op === '@dot')) || (op === '@dot' && this.peek() === 'd' && this.inside.includes('integral'))) break;
      if (op === '@mod' && this.inside.includes('equiv')) break;
      if (op === '@over' && this.has('qty')) break;
      this.i++;
      if (op === '@over') {
        const neg = this.take('@minus'), right = this.within('below', () => this.chain()), below = neg ? `-${right.t}` : bare(right);
        if (right.k === 'prod') this.note(`I put all of ${right.t} below the line. For less, say “end fraction” where it ends.`);
        this.take('@end');
        let low = below;
        if (/!$/.test(left.t) && /!$/.test(right.t) && this.now === '@times' && this.peek() !== undefined) { // n! over k! times (n-k)! is meant all below
          this.i++;
          low = right.t + this.power().t;
          this.note(`I put all of ${low} below the line. For less, say “end fraction” where it ends.`);
        } else if (this.now === '@times') this.note(`Only ${below} is below the line. For more, say “over the quantity …”.`);
        left = { t: `\\frac{${bare(left)}}{${low}}`, k: 'frac' };
        if (!this.has('root') && ['@plus', '@minus'].includes(this.now) && /^(?:[a-zA-Z]|\d+)$/.test(right.t) && /^(?:[a-zA-Z]|\d+)$/.test(this.peek() || '') && (!this.peek(2) || RELS[this.peek(2)])) this.note(`Only ${right.t} is below the line. For more, say “over the quantity …”.`);
        if (this.starts() && this.now !== '@qty') { const more = this.chain(); left = { t: tight(left.t, more.t), k: 'prod' }; }
      } else {
        const right = this.chain(), a = left.k === 'sum' ? paren(left) : left.t, b = right.k === 'sum' ? paren(right) : right.t;
        const sign = op === '@times' ? (left.k === 'num' && right.k === 'num' ? '\\times' : /^\\left\(/.test(b) || (left.k === 'num' && /^[A-Za-z\\]/.test(b)) ? '' : left.k === 'call' && right.k === 'call' ? '\\,' : '\\cdot') : { '@dot': '\\cdot', '@cross': '\\times', '@otimes': '\\otimes', '@conv': '*', '@mod': '\\bmod' }[op];
        left = { t: sign === '\\,' ? `${a}\\,${b}` : sign ? `${a} ${sign} ${b}` : tight(a, b), k: 'prod' };
      }
    }
    return left;
  }

  /** Things said one after the other are multiplied: "two pi r". */
  chain() {
    let left = this.power();
    while (left.k !== 'set' && this.starts()) {
      const right = this.power();
      if (right.k === 'num') { throw NO; }
      const gap = /^\\(?:sin|cos|tan|ln|log|exp|sec|csc|cot|int|sum)/.test(right.t) && !/^\d+$/.test(left.t) ? ' ' : '';
      left = { t: gap ? `${left.t} ${right.t}` : tight(left.t, right.t), k: 'prod' };
    }
    return left;
  }

  /** Whether another factor begins here. */
  starts() {
    const w = this.now;
    if (!w) return false;
    if (w === 'd') return !this.differential();
    if (this.has('below') && /^@(?:sum|prod|int|lim)$/.test(w)) return false;
    if (w === 'a' && this.has('list')) return true;
    if (/^@(?:hbar|sqrt|cbrt|root|abs|norm|floor|ceil|open|qty|grad|vec|sum|prod|int|det|partial|der|pder|E|Var|sqof|cuof|inf|lim|ident|transof|invof|lap)$/.test(w)) return !(w === '@partial' && this.has('partial')) && !(this.has('fn') && /^@(?:sum|prod|int|lim)$/.test(w));
    if (this.has('fn') && (FUNCS[w] || (/^[A-Za-z]$/.test(w) && this.peek() === 'of'))) return false;
    return /^[A-Za-z]$/.test(w) || GREEK.includes(w) || !!FUNCS[w] || w === 'capital' || w === 'big' || /^\d+(?:\.\d+)?$/.test(w);
  }
  differential() { return this.now === 'd' && (/^[A-Za-z]$/.test(this.peek() || '') || GREEK.includes(this.peek())) && this.inside.includes('integral'); }

  power() {
    let base = this.atom();
    for (;;) {
      const w = this.now;
      if (w === '@sq' || w === '@cu') {
        if (this.has('qty') && this.quantityEnds()) return base;
        this.i++;
        base = this.raise(base, w === '@sq' ? '2' : '3');
      } else if (w === '@to') {
        if (this.has('qty') && this.quantityEnds()) return base;
        this.i++;
        base = this.raise(base, this.exponent(base));
      } else if (w === '@subs') { this.i++; base = { ...base, t: `${base.t}_${one(this.subscript())}`, k: 'atom' }; }
      else if (w === '@fact') { this.i++; base = { t: `${simple(base) ? base.t : paren(base)}!`, k: 'atom' }; }
      else if (w === '@prime' || w === '@prime2' || w === '@prime3') {
        this.i++;
        base = { ...base, t: `${base.t}${"'".repeat({ '@prime': 1, '@prime2': 2, '@prime3': 3 }[w])}`, k: 'atom', fn: true };
        if (this.now === 'of') base = this.call(base);
      } else if (w === '@hat' || w === '@bar' || w === '@tilde' || w === '@ddot' || (w === '@dot' && !this.peek())) { this.i++; const l = base.t.length > 2 && !/^\\[a-z]+$/.test(base.t); base = { ...base, t: `\\${{ '@hat': l ? 'widehat' : 'hat', '@bar': l ? 'overline' : 'bar', '@tilde': 'tilde', '@ddot': 'ddot', '@dot': 'dot' }[w]}{${base.t}}` }; }
      else if (w === '@trans') { this.i++; base = this.raise(base, '\\mathsf{T}'); }
      else if (w === '@conj') { this.i++; base = { ...base, t: `\\overline{${base.t}}` }; }
      else if (w === '@comp') { this.i++; base = this.raise(base, 'c'); }
      else if (w === 'inverse') { this.i++; base = this.raise(base, '-1'); if (this.now === 'of' && base.k === 'pow') base = this.call({ ...base, fn: true }); }
      else if (w === 'star') { this.i++; base = this.raise(base, '*'); }
      else if (w === '@deg') { this.i++; base = { t: `${base.t}^{\\circ}`, k: 'atom' }; }
      else if (w === '@pct') { this.i++; base = { t: `${base.t}\\%`, k: 'atom' }; }
      else if (w === '@choose') { this.i++; const k = this.power(); base = { t: `\\binom{${base.t}}{${k.t}}`, k: 'atom' }; }
      else return base;
    }
  }
  /** "the quantity a plus b squared": the last power belongs to all of it, unless a part before it has one of its own. */
  quantityEnds() {
    const next = this.w[this.i + (this.now === '@to' ? 2 : 1)], more = ['@plus', '@minus', '@pm', '@end', '@times', '@close'].includes(next) || RELS[next] ? next !== undefined && !RELS[next] && next !== '@times' : this.starts.call({ ...this, now: next, has: () => false, peek: () => '', differential: () => false });
    if (more) return false;
    const had = this.w.slice(this.from, this.i).some((w) => ['@sq', '@cu', '@to'].includes(w));
    this.note(had ? 'The last power is only on the last part. If it is on all of the quantity, say “end quantity” before it.' : 'The power is on all of the quantity. If it is only on the last part, say “end quantity” after it.');
    return !had;
  }
  raise(base, e) {
    if (e === NO) throw NO;
    const own = simple(base) || base.k === 'call';
    if (base.k === 'pow') return { t: `\\left(${base.t}\\right)^${one(e)}`, k: 'pow' };
    return { t: `${own ? base.t : paren(base)}^${one(e)}`, k: 'pow', base: base.t };
  }

  exponent(base) {
    if (POWERS[this.now]) { const p = POWERS[this.w[this.i++]]; this.take('power'); return p; }
    if (this.now === '@qty' || this.now === '@open') { const n = this.group(true); return n.t; }
    const neg = this.take('@minus') ? '-' : '';
    if (/^\d+$/.test(this.now) && ORD[this.peek()]) { const f = this.atom(); this.take('power'); return `${neg}${f.t}`; }
    const e = base.t === 'e' || base.t === '\\exp', many = /^\d+$/.test(this.now || '') && /^[a-z]$/.test(this.peek() || '') && this.peek() !== 'd', n = this.within('exp', () => (e || many ? this.chain() : this.power()));
    let t = `${neg}${n.t}`;
    if (this.now === 'power') this.i++;
    if (this.now === '@th') this.i++;
    if (e && this.now === '@over' && !this.has('fn')) {
      this.i++;
      t = `${neg}\\frac{${n.t}}{${this.chain().t}}`;
      this.note('The fraction stands in the exponent. If it is all of that over something, say “all over”.');
    } else if (!e && /^\d*[a-zA-Z]$/.test(n.t) && !neg && (this.now === '@minus' || this.now === '@plus') && /^\d+$/.test(this.peek() || '') && !['@sq', '@cu', '@to', '@over'].includes(this.peek(2)) && !this.starts.call({ ...this, now: this.peek(2), has: () => false, peek: () => '', differential: () => false })) {
      const s = this.take('@minus', '@plus');
      t = `${n.t}${s === '@minus' ? '-' : '+'}${this.w[this.i++]}`;
      this.note(`I took ${t} as the exponent. If only ${n.t} is, say “the quantity ${base.t} to the ${n.t}, end quantity”.`);
    } else if (['@plus', '@minus'].includes(this.now) && !this.inside.includes('fn') && !(this.w.includes('@int') && this.peek() === 'c') && !(e && /^(?:i\\pi|\\pi i)$/.test(t))) this.note(`Only ${t} is in the exponent. For more, say “to the quantity …”.`);
    this.take('@end');
    return t;
  }

  subscript() {
    if (this.now === '@qty' || this.now === '@open') return this.group(true).t;
    let out = '';
    const piece = () => {
      const w = this.now;
      if (/^\d+$/.test(w || '')) { this.i++; return w; }
      if (w === '@inf') { this.i++; return '\\infty'; }
      if (/^(?:max|min|total|initial|final|in|out|eff|avg|net|kin|pot)$/.test(w || '') || w === '@max' || w === '@min') { this.i++; return `\\text{${w.replace('@', '')}}`; }
      return this.letter();
    };
    out = piece();
    // "a sub i j" and "x sub n plus one": both belong below.
    if (/^[ijmn]$/.test(out) && /^[ijkmn]$/.test(this.now || '') && this.peek() !== 'of') out += this.w[this.i++];
    else if (/^[nkmi]$/.test(out) && ['@plus', '@minus'].includes(this.now) && this.peek() === '1' && !['@over', '@sq', '@cu', '@to'].includes(this.peek(2))) { out += (this.w[this.i++] === '@plus' ? '+' : '-') + this.w[this.i++]; this.note(`I put ${out} below. If only ${out[0]} belongs there, say “the quantity … end quantity” around it.`); }
    return out;
  }

  letter() {
    const w = this.now;
    if (w === 'capital' || w === 'big' || w === 'uppercase') {
      const n = this.peek() || '';
      this.i += 2;
      if (/^[A-Za-z]$/.test(n)) return n.toUpperCase();
      if (BIG.has(n)) return `\\${n[0].toUpperCase()}${n.slice(1)}`;
      throw NO;
    }
    if (w === 'lowercase' || w === 'small') { const n = this.peek() || ''; this.i += 2; if (/^[A-Za-z]$/.test(n)) return n.toLowerCase(); throw NO; }
    if (/^[A-Za-z]$/.test(w || '')) { this.i++; return w; }
    if (GREEK.includes(w)) {
      this.i++;
      if (w === 'delta' && /^[xytsvrpqEVTGHSUPQ]$/.test(this.now || '')) return '\\Delta';
      return { epsilon: '\\varepsilon', phi: '\\varphi' }[w] || `\\${w}`;
    }
    throw NO;
  }

  group(bare = false) {
    const open = this.w[this.i++];
    if (open === '@open') { const n = this.within('paren', () => this.relationOrExpr()); this.need('@close'); return bare ? n : { t: paren(n), k: 'atom', group: n }; }
    // Where the end is said, all in between is read as it stands.
    let deep = 0, closed = false;
    for (let j = this.i; j < this.w.length && !RELS[this.w[j]]; j++) { if (this.w[j] === '@qty' || this.w[j] === '@open') deep++; else if (this.w[j] === '@end' || this.w[j] === '@close') { if (!deep) { closed = this.w[j] === '@end'; break; } deep--; } }
    const from = this.from;
    this.from = this.i;
    const n = this.within(closed ? 'paren' : 'qty', () => this.sum()), ended = this.take('@end', '@close');
    this.from = from;
    if (n.k !== 'sum' && !ended) return n;
    if (this.now === '@over' || this.now === '@allover' || bare) { if (this.now === '@allover') this.w[this.i] = '@over'; return { t: n.t, k: 'whole' }; }
    return { t: paren(n), k: 'atom', group: n };
  }
  relationOrExpr() { return this.expr(); }

  call(f) {
    this.need('of');
    if (this.now === '@open') { const n = this.args(() => { this.i++; const a = this.list(); this.need('@close'); return a; }); return { t: `${f.t}(${n})`, k: 'call' }; }
    if (this.now === '@qty') return { t: `${f.t}(${this.group(true).t})`, k: 'call' };
    let t = this.args(() => this.list(true));
    // "f of x plus h" is f(x+h) wherever it is said; "f of x plus g of x" are two of them.
    if (this.now === '@plus' && (this.peek() === 'h' || (this.peek() === 'delta' && this.peek(2) === 'x')) && this.peek(2) !== 'of') {
      this.i++;
      t += `+${this.power().t}`;
      this.note(`I took ${f.t}(${t}). If the end is added afterwards, say “${f.t} of x, end quantity, plus …”.`);
    } else if (['@plus', '@minus'].includes(this.now) && /^(?:[a-z]|\d+)$/.test(this.peek() || '') && !['of', '@prime', '@sq', '@cu', '@to'].includes(this.peek(2)) && !/^[a-z]$/.test(this.peek(2) || '') && !this.has('exp')) this.note(`Only ${t} is inside ${f.t}(…). For more, say “${f.t} of the quantity …”.`);
    this.take('@end');
    return { t: `${f.t}(${t})`, k: 'call' };
  }
  args(go) { return this.within('fn', go); }
  list(tightly = false) {
    const out = [], next = () => (tightly ? this.signedChain() : this.within('paren', () => this.expr()).t);
    out.push(next());
    while (this.now === '@comma' && this.i + 1 < this.w.length && !['where', 'and', '@forall', 'then'].includes(this.peek())) {
      const got = this.maybe(() => { this.i++; const x = next(); if (tightly && RELS[this.now]) { if (!this.inside.includes('call')) return x; } return x; });
      if (got === null) break;
      out.push(got);
    }
    return out.join(', ');
  }
  signedChain() { const n = this.take('@minus') ? '-' : ''; return n + this.chain().t; }

  /** The argument of sine and the like. */
  func(w) {
    this.i++;
    let f = FUNCS[w], raised = '';
    if (w === 'log' && this.take('@base')) f += `_${one(this.within('bound', () => this.power()).t)}`;
    else if (w === 'log' && this.now === '@subs') { this.i++; f += `_${one(this.subscript())}`; }
    if (this.now === '@sq' || this.now === '@cu') { raised = this.w[this.i++] === '@sq' ? '^2' : '^3'; } else if (this.now === '@to' && (POWERS[this.peek()] || /^[n\d]$/.test(this.peek() || ''))) { this.i++; const e = this.exponent({ t: f }); raised = `^${one(e)}`; }
    const of = this.take('of'), start = this.now;
    if (!start) throw NO;
    if (this.now === '@open' || this.now === '@qty') {
      const quantity = this.now === '@qty', n = this.group(true);
      if (quantity && n.k !== 'whole') return { t: `${f}${raised} ${n.t}`, k: 'fn' };
      return { t: `${f}${raised}\\left(${n.t}\\right)`, k: 'fn' };
    }
    const neg = this.take('@minus') ? '-' : '';
    let a = this.within('fn', () => this.chain());
    if (this.now === '@over' && !raised) {
      const den = this.peek(), same = a.t === den || a.t === `\\${den}`, whole = !same && !FUNCS[den] && !/^@/.test(den || '@') && (of || /\\(?:pi|theta)/.test(a.t));
      if (whole) {
        this.i++;
        a = { t: `\\frac{${a.t}}{${this.within('fn', () => this.chain()).t}}`, k: 'frac' };
        if (!/\\pi/.test(a.t)) this.note(`The whole fraction is inside ${f}. For ${f} by itself above the line, say “all over”.`);
      } else if (!same && !FUNCS[den]) this.note(`${f} stands above the line. For a fraction inside it, say “of the quantity …”.`);
    }
    if (!raised && a.k === 'pow' && !neg && !/^\\(?:sin|cos|tan|log|ln)$/.test('') && /^(?:[a-z]|\\[a-z]+)$/.test(a.base || '') && !/^\\(?:exp)/.test(f)) this.note(`The power is on ${a.base}. For ${f}${/2$/.test(a.t) ? '^2' : a.t.slice(a.base.length)} ${a.base}, say “${w === 'ln' ? 'natural log' : w} ${/2$/.test(a.t) ? 'squared' : /3$/.test(a.t) ? 'cubed' : 'to the …'} ${a.base.replace('\\', '')}”.`);
    if (of && ['@plus', '@minus'].includes(this.now) && (/^(?:[a-z]|\d+)$/.test(this.peek() || '') || GREEK.includes(this.peek())) && !['of', '@prime'].includes(this.peek(2)) && !this.inside.includes('integral')) this.note(`Only ${neg}${a.t} is inside ${f}. For more, say “${w === 'ln' ? 'natural log' : w} of the quantity …”.`);
    this.take('@end');
    return { t: !neg && (simple(a) || a.k === 'call') && !/\s/.test(a.t) ? `${f}${raised} ${a.t}` : `${f}${raised}\\left(${neg}${a.t}\\right)`, k: 'fn' };
  }

  bounds(sign, { eq = true } = {}) {
    let low = '', high = '';
    if (this.take('from', 'as')) {
      const bound = () => this.within('bound', () => this.sum().t);
      low = bound();
      if (eq && this.take('@eq')) low += `=${bound()}`;
      this.need('to', '@to', 'until', '@goes');
      high = bound();
    } else if (this.take('@over', 'on', 'for')) { this.take('all'); low = this.within('bound', () => this.relation()); }
    return `${sign}${low && `_${one(low)}`}${high && `^${one(high)}`}`;
  }

  integral(w) {
    this.i++;
    let sign = this.bounds({ '@int': '\\int', '@oint': '\\oint', '@iint': '\\iint', '@iiint': '\\iiint' }[w]);
    this.take('of');
    const body = this.differentialHere() ? { t: '', k: 'none' } : this.within('integral', () => this.expr());
    if (sign === '\\int' && this.now === 'from') sign = this.bounds(sign);
    let ds = '';
    const many = w !== '@int' || (/^\\int_[^^]*$/.test(sign) && !this.inside.includes('integral'));
    let dot = '';
    if (this.now === '@dot' && this.peek() === 'd') { this.i++; dot = ' \\cdot '; }
    while (this.now === 'd' || this.now === '@wrt') { if (this.w[this.i++] === '@wrt') { ds += `\\,d${this.letter()}`; break; } ds += `\\,d${this.differentialName()}`; if (!many) break; }
    if (dot) ds = ds.replace(/^\\,/, dot);
    // An area and a volume have capitals, however they are heard.
    ds = w === '@iint' ? ds.replace(/^\\,d(a|s)$/, (_, v) => `\\,d${v.toUpperCase()}`) : w === '@iiint' ? ds.replace(/^\\,dv$/, '\\,dV') : ds;
    if (!ds && sign === '\\int' && this.now === 'from') sign = this.bounds(sign);
    if (/^\\int$/.test(sign) && this.now === 'from') sign = this.bounds(sign);
    if (!ds) {
      const vars = [...new Set(body.t.replace(/\\(?:left|right|frac|sqrt|[a-z]+)(?![a-z])/gi, (m) => (/theta|varphi/.test(m) ? m : ' ')).match(/\\theta|\\varphi|(?<![A-Za-z\\])[a-z](?![A-Za-z])/g) || [])].filter((v) => v !== 'e' && v !== 'i'), of = ['x', 't', 'u', '\\theta', 'y', 'r', 's', 'z'].filter((v) => vars.includes(v));
      if (!of.length || w !== '@int') throw NO;
      ds = `\\,d${of[0]}`;
      if (vars.length > 1) this.note(`I integrated over ${of[0]}. For another, say “d y” or “with respect to y” at the end.`);
    }
    const inner = body.k === 'sum' && !body.neg ? paren(body) : body.t;
    return { t: `${sign}${inner && ` ${inner}`}${inner ? ds : ds.replace(/^\\,/, ' ')}`, k: 'big' };
  }
  differentialHere() { return this.now === 'd' && !!this.peek() && this.peek(2) === undefined; }
  differentialName() { const v = this.letter(); return this.take('@sq') ? `^2${v}` : v; }

  bigsum(w) {
    this.i++;
    const sign = w === '@sum' ? '\\sum' : '\\prod';
    if (this.now === 'of' ) {
      this.i++;
      const body = this.within('big', () => this.term());
      if (!['from', '@over', 'for', 'as'].includes(this.now)) { if (this.now === 'and') throw NO; throw NO; }
      return { t: `${this.bounds(sign)} ${body.t}`, k: 'big' };
    }
    const s = this.bounds(sign);
    if (s === sign) throw NO;
    this.take('of');
    const body = this.within('big', () => this.term());
    if (['@plus', '@minus'].includes(this.now) && !this.has('integral')) this.note(`Only ${body.t} is inside the ${w === '@sum' ? 'sum' : 'product'}. For more, say “of the quantity …”.`);
    return { t: `${s} ${body.k === 'sum' ? paren(body) : body.t}`, k: 'big' };
  }

  limit(w, behind = false) {
    this.i++;
    const name = { '@lim': '\\lim', '@supr': '\\sup', '@infi': '\\inf', '@max': '\\max', '@min': '\\min' }[w];
    let below = '';
    if (this.take('as', '@over', 'for', 'when')) {
      if (w === '@lim') {
        below = this.within('bound', () => this.power().t);
        this.need('@goes', '@to', 'to');
        const to = this.within('bound', () => this.sum().t);
        let side = '';
        if (this.now === 'from') { this.i++; this.take('the'); const s = this.need('right', 'left', 'above', 'below'); side = /right|above/.test(s) ? '^+' : '^-'; } else if (this.now === '@plus' && (this.peek() === 'of' || !this.peek())) { this.i++; side = '^+'; } else if (this.now === '@minus' && this.peek() === 'of') { this.i++; side = '^-'; }
        below = `${below} \\to ${to}${side}`;
      } else { this.take('all'); below = this.within('bound', () => this.relation()); }
    } else if (w === '@lim') {
      this.need('of');
      const body = this.within('big', () => this.expr()), at = this.i;
      if (this.now !== 'as') throw NO;
      this.w = [...this.w.slice(0, at), '@lim', ...this.w.slice(at)];
      const { t } = this.limit(w, true);
      return { t: `${t} ${body.k === 'sum' ? paren(body) : body.t}`, k: 'big' };
    }
    if (behind) return { t: `${name}_{${below}}` };
    this.take('of', '@comma');
    if (this.now === 'of') this.i++;
    const body = this.within('big', () => this.expr());
    return { t: `${name}${below && (w === '@lim' ? `_{${below}}` : `_${one(below)}`)} ${body.k === 'sum' ? paren(body) : body.t}`, k: 'big' };
  }

  /** "d y d x", "d squared y over d x squared", "d by d x of …", and the same with "partial". */
  quotient(sign, of) {
    const next = (n = 0) => this.w[this.i + n];
    if (!this.take(of)) throw NO;
    let up = '', top = '';
    if (this.take('@sq')) up = '^2'; else if (this.take('@cu')) up = '^3'; else if (next() === '@to' && next(1) === 'n') { this.i += 2; up = '^n'; }
    this.take('of');
    if (next() !== of && !['@over', 'by'].includes(next())) top = this.within('partial', () => { const a = this.atom(); return a.t; });
    this.take('@over', 'by');
    let low = '';
    while (next() === of) {
      this.i++;
      low += `${low && (sign === 'd' ? '\\,' : '\\,')}${sign === 'd' ? 'd' : '\\partial '}${this.letter()}`;
      if (this.take('@sq')) low += '^2'; else if (this.take('@cu')) low += '^3'; else if (next() === '@to' && next(1) === 'n') { this.i += 2; low += '^n'; }
      if (sign === 'd') break;
    }
    if (!low) throw NO;
    const s = sign === 'd' ? 'd' : '\\partial', orders = [...low.matchAll(/(?:d|\\partial )(?:\\?[A-Za-z]+)(?:\^(\w))?/g)].map((m) => m[1] || '1'), all = orders.includes('n') ? 'n' : String(orders.reduce((n, x) => n + Number(x), 0));
    if (up ? up.slice(1) !== all : all !== '1') throw NO; // "d squared y d x" is not a thing
    const f = `\\frac{${s}${up}${top && (sign === 'd' ? top : ` ${top}`)}}{${low}}`;
    if (top) return { t: f, k: 'frac' };
    this.take('of');
    const body = this.after();
    return { t: `${f} ${body}`, k: 'fn' };
  }
  /** What a derivative is taken of: all of the sum, as it is mostly meant. */
  after() {
    const b = this.within('paren', () => this.sum());
    if (b.k === 'sum') this.note('All that follows is differentiated. If only the first part is, say “end quantity” after it.');
    this.take('@end');
    return b.k === 'sum' ? paren(b) : b.t;
  }

  derivative(w) {
    this.i++;
    const n = Number(this.w[this.i++]), s = w === '@der' ? 'd' : '\\partial', body = this.within('paren', () => this.sum());
    let v = '';
    if (this.take('@wrt')) v = this.letter();
    else { const vars = [...new Set(body.t.replace(/\\[a-z]+/gi, ' ').match(/[a-z]/g) || [])]; if (vars.includes('x')) v = 'x'; else if (vars.length === 1 && 'tuyrsz'.includes(vars[0])) [v] = vars; else throw NO; }
    if (v.startsWith('\\')) v = ` ${v}`.trim();
    const up = n > 1 ? `^${n}` : '', dv = `${s}${s === 'd' ? '' : ' '}${v}${up}`;
    if (body.k === 'atom') return { t: `\\frac{${s}${up}${s === 'd' ? '' : ' '}${body.t}}{${dv}}`, k: 'frac' };
    if (body.k === 'sum') this.note('All of the sum is differentiated. If only the first part is, say each part by itself.');
    return { t: `\\frac{${s}${up}}{${dv}} ${body.k === 'sum' ? paren(body) : body.t}`, k: 'fn' };
  }

  matrix() {
    this.i++;
    const size = (w) => (/^\d+$/.test(w) ? Number(w) : 0), r = size(this.w[this.i++]), c = size(this.w[this.i++]), rows = [[]];
    if (!r && this.w[this.i - 2] !== '@none') throw NO;
    if (!r && /^[A-Za-z]$/.test(this.now || '') && (this.i + 1 >= this.w.length || !(/^[A-Za-z\d]+$/.test(this.peek()) || this.peek() === '@minus'))) { const n = this.power(); return { ...n }; }
    const cell = () => this.within('cell', () => { const n = this.take('@minus') ? '-' : ''; return n + this.power().t; });
    while (this.i < this.w.length) {
      if (this.take('@row', '@comma', 'and')) { while (this.take('@row', '@comma', 'and')); if (!r && rows.at(-1).length) rows.push([]); continue; }
      const got = this.maybe(cell);
      if (got === null) break;
      rows.at(-1).push(got);
      if (r && rows.at(-1).length === c && rows.length < r) rows.push([]);
      if (r && rows.length === r && rows.at(-1).length === c) break;
    }
    if (!rows.at(-1).length) rows.pop();
    if (!rows.length || rows.some((x) => x.length !== rows[0].length) || (r && (rows.length !== r || rows[0].length !== c)) || (rows.length === 1 && !r)) throw NO;
    return { t: `\\begin{pmatrix} ${rows.map((x) => x.join(' & ')).join(' \\\\ ')} \\end{pmatrix}`, k: 'atom' };
  }
  vector(w) {
    this.i++;
    const cells = [];
    while (this.i < this.w.length) { this.take('@comma', 'and'); const got = this.maybe(() => this.within('cell', () => { const n = this.take('@minus') ? '-' : ''; return n + this.power().t; })); if (got === null) break; cells.push(got); }
    if (cells.length < 2) throw NO;
    return { t: `\\begin{pmatrix} ${cells.join(w === '@rowvec' ? ' & ' : ' \\\\ ')} \\end{pmatrix}`, k: 'atom' };
  }

  set() {
    this.i++;
    const first = this.within('set', () => this.relation());
    if (this.take('@st', 'with', 'where')) return { t: `\\left\\{ ${first} \\mid ${this.statement()} \\right\\}`, k: 'atom' };
    const all = [first];
    while (this.take('@comma', 'and')) { this.take('and'); if (this.take('@dots')) { all.push('\\ldots'); continue; } all.push(this.expr().t); }
    if (all.length < 2) throw NO;
    return { t: `\\left\\{ ${all.join(', ')} \\right\\}`, k: 'atom' };
  }

  chance(open, sign, close) {
    this.i++;
    const round = this.now === '@open', inside = () => {
      let s = this.within('paren', () => (this.now === '@qty' ? this.group(true) : round ? this.expr() : this.chain())).t;
      if (sign === '\\mathbb{P}' && !round && this.now === '@eq' && /^[XYZNTWK]$/.test(s) && /^(?:[a-z]|\d+)$/.test(this.peek() || '')) { this.i++; s += ` = ${this.chain().t}`; this.note(`I took “${s}” as what the probability is of. If it is the value, say “the probability of open paren … close paren equals …”.`); }
      if (RELS[this.now] && sign === '\\mathbb{P}' && this.now !== '@eq') { const op = this.w[this.i++]; s += ` ${RELS[op]} ${this.within('paren', () => this.chain()).t}`; }
      while (this.now === 'and' || this.now === 'or' || (this.now === '@comma' && sign !== '\\mathbb{E}')) { const j = this.w[this.i++]; s += `${sign.includes('Cov') || j === '@comma' ? ', ' : j === 'and' ? ' \\cap ' : ' \\cup '}${this.chain().t}`; }
      if (this.take('@given')) s += ` \\mid ${this.within('paren', () => (round ? this.expr() : this.chain())).t}`;
      return s;
    };
    if (round) this.i++;
    const s = inside();
    if (round) this.need('@close');
    if (sign === '\\mathbb{E}' && /^\w\^2$/.test(s)) this.note(`The square is inside. For the square of the mean, say “the square of the expected value of ${s[0]}”.`);
    return { t: `${sign}\\left${open}${s}\\right${close}`, k: 'call' };
  }

  around(a, b, { root = false } = {}) {
    this.i++;
    this.take('of');
    const n = this.now === '@qty' || this.now === '@open' ? this.group(true) : this.within(root ? 'root' : 'mag', () => (root ? this.rootBody() : this.sum()));
    if (n.k === 'sum' && !root && !n.neg && !RELS[this.now] && !['@implies', '@allover', '@allsq', '@end'].includes(this.now)) this.note(`All of ${n.t} is inside. If only the first part is, say “end quantity” after it.`);
    this.take('@end');
    return { t: `${a}${n.t}${b}`, k: 'atom' };
  }
  rootBody() {
    let n = this.chain(), told = false;
    if (this.now === '@over') {
      if (n.k === 'num') return n; // the square root of three over two
      this.i++;
      n = { t: `\\frac{${n.t}}{${this.chain().t}}`, k: 'frac' };
      this.note('The whole fraction is under the root. If only the top is, say “end root” before “over”.');
      told = true;
    }
    if (['@plus', '@minus'].includes(this.now) && !['@sqrt', '@cbrt', '@root'].includes(this.peek())) {
      n = this.sum(n);
      if (!told && !/^(?:[^+\s]*\^2|1) [+-]/.test(n.t) && this.now !== '@allover' && this.now !== '@end') this.note('Everything after “root” is under it. If it ends earlier, say “end root” there.');
    } else while (this.now === '@times' || this.now === '@dot') { this.i++; const r = this.power(); n = { t: n.k === 'num' && r.k === 'num' ? `${n.t} \\cdot ${r.t}` : tight(n.t, r.t), k: 'prod' }; }
    return n;
  }

  atom() {
    const w = this.now;
    if (w === undefined) throw NO;
    if (/^\d+(?:\.\d+)?$/.test(w)) {
      this.i++;
      const o = ORD[this.now];
      if (o && !(this.now === 'second') && Number.isInteger(Number(w)) && (w === '1') === !/s$|halves/.test(this.now)) { this.i++; this.take('of'); return { t: `\\frac{${w}}{${o}}`, k: 'frac' }; }
      return { t: w, k: 'num' };
    }
    if (FUNCS[w]) return this.func(w);
    switch (w) {
      case '@int': case '@oint': case '@iint': case '@iiint': return this.integral(w);
      case '@sum': case '@prod': return this.bigsum(w);
      case '@lim': case '@supr': case '@infi': case '@max': case '@min': return this.limit(w);
      case '@sqrt': return this.around('\\sqrt{', '}', { root: true });
      case '@cbrt': return this.around('\\sqrt[3]{', '}', { root: true });
      case '@root': { this.i++; const n = POWERS[this.now.replace(' ', '')]; if (!n) throw NO; return this.around(`\\sqrt[${n}]{`, '}', { root: true }); }
      case '@abs': return this.around('\\left|', '\\right|');
      case '@norm': { this.i++; const p = this.now === '@none' ? '' : { 1: '_1', 2: '_2', p: '_p' }[this.now] || '_{\\infty}'; return this.around('\\left\\|', `\\right\\|${p}`); }
      case '@floor': return this.around('\\left\\lfloor ', ' \\right\\rfloor');
      case '@ceil': return this.around('\\left\\lceil ', ' \\right\\rceil');
      case '@open': case '@qty': return this.group();
      case '@inf': this.i++; return { t: '\\infty', k: 'atom' };
      case '@dots': this.i++; return { t: '\\ldots', k: 'atom' };
      case '@grad': this.i++; this.take('of'); if (this.take('@sq')) return { t: `\\nabla^2 ${this.power().t}`, k: 'atom' }; if (this.now === '@dot' || this.now === '@cross') { const o = this.w[this.i++] === '@dot' ? '\\cdot' : '\\times'; return { t: `\\nabla ${o} ${this.power().t}`, k: 'prod' }; } return { t: `\\nabla ${this.power().t}`, k: 'atom' };
      case '@div': this.i++; return { t: `\\nabla \\cdot ${this.power().t}`, k: 'prod' };
      case '@curl': this.i++; return { t: `\\nabla \\times ${this.power().t}`, k: 'prod' };
      case '@lap': this.i++; return { t: `\\nabla^2 ${this.power().t}`, k: 'atom' };
      case '@der': case '@pder': return this.derivative(w);
      case '@partial': return this.quotient('p', '@partial');
      case '@E': return this.chance('[', '\\mathbb{E}', ']');
      case '@Var': return this.chance('(', '\\operatorname{Var}', ')');
      case '@Cov': return this.chance('(', '\\operatorname{Cov}', ')');
      case '@Pr': return this.chance('(', '\\mathbb{P}', ')');
      case '@det': case '@tr': case '@rank': { this.i++; const f = { '@det': '\\det', '@tr': '\\operatorname{tr}', '@rank': '\\operatorname{rank}' }[w], a = this.now === '@open' || this.now === '@qty' ? this.group(true) : this.within('fn', () => this.chain()); return { t: `${f}${/^\\begin/.test(a.t) ? a.t : `\\left(${a.t}\\right)`}`, k: 'call' }; }
      case '@transof': this.i++; return this.raise(this.atom(), '\\mathsf{T}');
      case '@invof': this.i++; return this.raise(this.atom(), '-1');
      case '@sqof': { this.i++; const a = this.atom(); return this.raise(a, '2'); }
      case '@cuof': { this.i++; const a = this.atom(); return this.raise(a, '3'); }
      case '@ident': this.i += 2; return { t: this.w[this.i - 1] === '@none' ? 'I' : `I_${one(this.w[this.i - 1])}`, k: 'atom', cap: true };
      case '@matrix': return this.matrix();
      case '@columnvec': case '@rowvec': return this.vector(w);
      case '@vec': { this.i++; const a = this.letter(); return { t: `\\vec{${a}}`, k: 'atom' }; }
      case '@set': return this.set();
      case '@empty': this.i++; return { t: '\\emptyset', k: 'atom' };
      case '@R': case '@N': case '@Z': case '@Q': case '@C': this.i++; { let t = `\\mathbb{${w[1]}}`; if (this.now === '@to' || this.now === '@sq' || this.now === '@cu') { const e = this.w[this.i++]; t += `^${one(e === '@sq' ? '2' : e === '@cu' ? '3' : this.exponent({ t: '' }))}`; } return { t, k: 'set' }; }
      case '@hbar': this.i++; return { t: '\\hbar', k: 'atom' };
      default:
    }
    if (w === 'd' && !this.differential()) {
      const got = this.maybe(() => this.quotient('d', 'd'));
      if (got) return got;
      if (this.inside.includes('integral')) throw NO;
    }
    const t = this.letter();
    if (t === '\\Delta' && /^[A-Za-z]$/.test(this.now || '') && this.now !== 'd') return { t: `\\Delta ${this.letter()}`, k: 'atom' };
    // P of A given B, and E of X
    if (t === 'P' && this.now === 'of' && !this.has('bound')) { this.w[this.i] = '@Pr'; const n = this.chance('(', '\\mathbb{P}', ')'); return { ...n, t: n.t.replace('\\mathbb{P}\\left', 'P\\left') }; }
    if (/^[A-Za-z]$/.test(t) && /^\d$/.test(this.now || '') && !this.has('cell') && !this.has('list')) { this.note(`I read “${t} ${this.now}” as ${t} with a small ${this.now} below.`); return { t: `${t}_${this.w[this.i++]}`, k: 'atom' }; }
    if (this.now === 'of' && !this.has('bound')) return this.call({ t, k: 'atom' });
    return { t, k: 'atom', cap: /^[A-Z]$/.test(t) };
  }
}

/** @param spoken what was said  @returns { latex, sure, notes, name } or null when it is not surely understood */
function toLatex(spoken) {
  const text = String(spoken || '').trim();
  if (!text || text.length > 600) return null;
  const known = famous(text);
  if (known) return { latex: known.latex, sure: true, notes: [], name: known.name };
  const chem = reaction(text);
  if (chem) return { latex: chem.latex, sure: !chem.notes.length, notes: chem.notes, name: '' };
  try {
    const words = tokens(text);
    if (!words?.length) return null;
    const p = new Parser(words), latex = p.all().replace(/ {2,}/g, ' ').trim();
    // A number, a word spelled out and a single letter are no formulas.
    if (words.length === 1 ? !GREEK.includes(words[0]) && !/^@(?:inf|empty|hbar|[RNZQC])$/.test(words[0]) : !words.some((w) => (/^@/.test(w) && w !== '@comma') || w === 'inverse' || w === 'star' || FUNCS[w] || GREEK.includes(w) || ORD[w] || w === 'of') && !/^\d[\d.]*(?: [A-Za-z]){1,3}$/.test(words.join(' '))) return null;
    return { latex, sure: !p.notes.length, notes: p.notes, name: '' };
  } catch (e) {
    if (e === NO || e instanceof TypeError) return null;
    throw e;
  }
}

module.exports = { toLatex, tokens, FAMOUS };
