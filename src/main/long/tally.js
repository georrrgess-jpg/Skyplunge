'use strict';
// The things of a job that wants the same done with each of them, counted here and not by the model: which are done,
// which cannot be done and why, and which are still open. So none is left out, none is done twice, and the sum at
// the end is true whatever the model believes.
const MOST = 1000, SHOWN = 6;

const short = (s, n = 40) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const plain = (s) => String(s).toLowerCase().replace(/[‘’“”"']/g, '').replace(/\s+/g, ' ').trim();
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const admits = (s) => /\b(?:not|except|but|apart from|other than|without|\w+n't|failed|missing|skipped|left out|could not|locked|unable)\b/i.test(s.replace(/’/g, "'"));
const complete = (s) => /^(?:(?:it(?:'s| is)|the (?:job|task|list|work) is|i(?:'ve| have)) )?(?:all )?(?:done|finished|complete[d]?|success(?:ful)?|all set)[.! ]*$/i.test(s.trim().replace(/’/g, "'"));

/** "Row 2 to 61" and "rows 2-61" to their sixty names; anything else is a name itself. */
function spread(text) {
  const m = /^(.*?)\s*#?(\d+)\s*(?:-|–|to|\.\.+)\s*(\d+)$/i.exec(text.trim());
  if (!m || /\d\s*$/.test(m[1]) || Number(m[3]) <= Number(m[2]) || Number(m[3]) - Number(m[2]) >= MOST || /^\d{4}$/.test(m[2])) return [text.trim()];
  const what = m[1].replace(/s$/i, '').trim();
  return Array.from({ length: m[3] - m[2] + 1 }, (_, i) => `${what ? `${what} ` : ''}${Number(m[2]) + i}`);
}

class Tally {
  /** @param own made from an `each` by itself, and not written down as the list of the job */
  constructor(names, { own = false } = {}) {
    this.items = [];
    this.own = own;
    this.carried = false; // the model has begun a fresh page since, so it does not know what is done
    this.add(names);
  }

  /** @returns how many of them are new */
  add(names) {
    const known = new Set(this.items.map((i) => plain(i.name))), was = this.items.length;
    for (const name of names) {
      if (!plain(name) || known.has(plain(name))) continue;
      if (this.items.length >= MOST) throw new Error(`a list holds at most ${MOST} things`);
      known.add(plain(name));
      this.items.push({ name: name.trim(), state: 'open', why: '' });
    }
    return this.items.length - was;
  }

  /** By its name, by its number at the end, or by the beginning of its name where that fits only one. */
  find(name) {
    const want = plain(name), { items } = this, exact = items.find((i) => plain(i.name) === want);
    if (exact || !want) return exact || null;
    const some = items.filter((i) => plain(i.name).startsWith(want) || (/^\d+$/.test(want) && new RegExp(`(?:^|\\D)${want}$`).test(i.name)));
    return some.length === 1 ? some[0] : null;
  }

  set(item, state, why = '') {
    Object.assign(item, { state, why: short(why.trim(), 90) });
  }

  of(state) {
    return this.items.filter((i) => i.state === state);
  }

  get open() {
    return this.of('open');
  }

  get done() {
    return this.of('done').length;
  }

  get over() {
    return this.items.length - this.open.length;
  }

  /** For the model, after each step. */
  line() {
    const { open } = this, left = this.of('left');
    return `${this.done} of ${this.items.length} done${left.length ? `, ${left.length} left out` : ''}.${open.length ? ` Next: ${open.slice(0, SHOWN).map((i) => short(i.name)).join(', ')}${open.length > SHOWN ? ' …' : ''}.` : ' None is open.'}`;
  }

  /** For the user: "58 of 60 are done. Not done: b.pdf (it is locked) and c.pdf." */
  sum() {
    const missing = [...this.of('left'), ...this.open], n = this.items.length;
    if (!missing.length) return `All ${n} are done.`;
    const named = missing.length > 4 ? `${missing.slice(0, 3).map((i) => short(i.name)).join(', ')} and ${missing.length - 3} more` : list(missing.map((i) => `${short(i.name)}${i.why ? ` (${i.why})` : ''}`));
    return `${this.done} of ${n} ${this.done === 1 ? 'is' : 'are'} done. Not done: ${named}.`;
  }

  /** What of `words` is wrong about it: "all 60" when two are missing, or another count. @returns the words without that */
  put(words) {
    const { done, items: { length: n } } = this, missing = n - done;
    const right = new Set([done, n, missing, this.open.length, this.of('left').length]);
    const wrong = (s) => {
      const all = /\b(?:all|every(?:one|thing)?|each|both|the whole)\b/i.test(s) && !admits(s);
      const fraction = /\b(\d+)\s*(?:of|\/)\s*(\d+)\b/i.exec(s);
      if (fraction && Number(fraction[2]) === n && Number(fraction[1]) !== done && !admits(s)) return true;
      if (missing && !admits(s) && (complete(s) || new RegExp(`\\b${n} (?:are|were|done|completed|finished|processed|(?:items?|files?|rows?|e-?mails?|entries|records)\\b)`, 'i').test(s))) return true;
      const counts = [...s.matchAll(/(?<![\d$£€.,:])(\d{1,4})(?= (?:of|are|were|items?|files?|rows?|mails?|e-?mails?|things?|done|ones?|left|more|orders?|entries|records|have|has)\b)/gi)].map((m) => Number(m[1]));
      return (missing > 0 && all) || counts.some((c) => c > 1 && !right.has(c));
    };
    const parts = words.split(/(?<=[.!?])\s+/), kept = parts.filter((s) => !wrong(s)), text = kept.join(' ');
    const names = [...this.of('left'), ...this.open];
    // He may have said it himself, in his own words.
    const said = !missing || (admits(text) && (names.length <= 4 ? names.every((i) => plain(text).includes(plain(i.name))) : [missing, done].some((c) => new RegExp(`\\b${c}\\b`).test(text))));
    return kept.length === parts.length && said ? words : `${this.sum()}${text ? ` ${text}` : ''}`;
  }

  toJSON() {
    return { own: this.own, items: this.items.map(({ name, state, why, parts }) => [name, { open: 0, done: 1, left: 2 }[state], why, ...(parts ? [parts] : [])]) };
  }

  static from({ own, items }) {
    const t = new Tally([], { own });
    t.items = items.map(([name, state, why = '', parts]) => ({ name: String(name), state: ['open', 'done', 'left'][state] || 'open', why: String(why), ...(Array.isArray(parts) ? { parts } : {}) }));
    t.carried = true;
    return t;
  }
}

module.exports = { Tally, spread, MOST, complete };
