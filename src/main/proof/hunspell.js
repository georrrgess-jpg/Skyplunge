'use strict';
// Reads the free Hunspell dictionaries (a list of words and one of endings) and says whether a word is in them.
// Endings are taken off the word that is asked about, never put onto all words beforehand: a dictionary is there in
// a moment and needs little memory, also for languages with many forms or with words made of others.

const LONGEST = 60, MOST_PARTS = 4;

function flagsOf(kind) {
  if (kind === 'long') return (s) => s.match(/../gsu) || [];
  if (kind === 'num') return (s) => s.split(',').filter(Boolean);
  return (s) => [...s];
}
const conditionOf = (text, suffix) => (text === '.' || !text ? null : new RegExp(suffix ? `(?:${safe(text)})$` : `^(?:${safe(text)})`));
// Conditions are made of letters, dots and [classes]. Anything else in them is a plain letter.
const safe = (s) => s.replace(/[\\^$*+?(){}|/]/g, '\\$&').replace(/\[\\\^/g, '[^');

class Hunspell {
  constructor(aff, dic) {
    this.is = {}; // which flag stands for what: NEEDAFFIX, FORBIDDENWORD ...
    this.rep = [];
    this.iconv = [];
    this.try = '';
    this.min = 3;
    this.aliases = [];
    this.pfx = new Map(); // the first letter of what is put on -> rules
    this.sfx = new Map(); // the last letter of it -> rules
    this.parse = flagsOf('');
    this.words = new Map();
    this.affixes(aff);
    this.list(dic);
  }

  affixes(text) {
    const lines = text.replace(/^\ufeff/, '').split(/\r?\n/), heads = new Map();
    for (const line of lines) {
      const p = line.trim().split(/\s+/), [what, a, b, c, d] = p;
      if (!what || what.startsWith('#')) continue;
      if (what === 'FLAG') this.parse = flagsOf(a);
      else if (what === 'TRY') this.try = a;
      else if (what === 'REP' && b !== undefined) this.rep.push([a.replace(/_/g, ' '), b.replace(/_/g, ' ')]);
      else if (what === 'ICONV' && b !== undefined) this.iconv.push([a, b]);
      else if (what === 'AF' && !(this.aliases.length === 0 && /^\d+$/.test(a) && b === undefined && !this.af)) this.aliases.push(this.parse(a));
      else if (what === 'AF') this.af = true;
      else if (what === 'COMPOUNDMIN') this.min = Number(a) || 1;
      else if (/^(?:NEEDAFFIX|PSEUDOROOT|FORBIDDENWORD|NOSUGGEST|ONLYINCOMPOUND|COMPOUNDFLAG|COMPOUNDBEGIN|COMPOUNDMIDDLE|COMPOUNDEND|COMPOUNDLAST|COMPOUNDPERMITFLAG|KEEPCASE|CIRCUMFIX|WARN)$/.test(what)) this.is[{ PSEUDOROOT: 'NEEDAFFIX', COMPOUNDLAST: 'COMPOUNDEND' }[what] || what] = a;
      else if (what === 'SFX' || what === 'PFX') {
        const key = what + a;
        if (!heads.has(key)) { heads.set(key, { cross: b === 'Y', left: Number(c) || 0 }); continue; }
        const head = heads.get(key), suffix = what === 'SFX';
        if (head.left-- <= 0 || c === undefined) continue;
        const [add, more] = c.split(/\/(?=[^/]*$)/), put = add === '0' ? '' : add;
        const strip = b === '0' ? '' : b;
        const rule = { flag: a, cross: head.cross, strip, add: put, when: conditionOf(d, suffix), next: more ? this.flags(more) : null };
        const at = put ? (suffix ? put.at(-1) : put[0]) : '', map = suffix ? this.sfx : this.pfx;
        if (!map.has(at)) map.set(at, []);
        map.get(at).push(rule);
      }
    }
    this.compounds = !!(this.is.COMPOUNDFLAG || this.is.COMPOUNDBEGIN);
  }

  flags(s) {
    return this.aliases.length && /^\d+$/.test(s) ? this.aliases[Number(s) - 1] || [] : this.parse(s);
  }

  list(text) {
    const kept = new Map(); // most words share their flags with many others
    for (const line of text.replace(/^\ufeff/, '').split(/\r?\n/).slice(1)) {
      const entry = /^((?:\\\/|[^/\t])+)(?:\/([^\s]*))?/.exec(line);
      if (!entry) continue;
      const word = entry[1].replace(/\\\//g, '/').replace(/\s+(?:\w\w:.*)$/, '').trim(), marks = entry[2] || '';
      if (!word) continue;
      if (!kept.has(marks)) kept.set(marks, marks ? new Set(this.flags(marks)) : null);
      const flags = kept.get(marks), before = this.words.get(word);
      if (before === undefined) this.words.set(word, flags);
      else if (flags || before) this.words.set(word, Array.isArray(before) ? [...before, flags] : [before, flags]); // the same word twice: two meanings
    }
  }

  /** Every entry of a word: [Set or null] */
  entries(word) {
    const e = this.words.get(word);
    return e === undefined ? [] : Array.isArray(e) ? e : [e];
  }

  /** @param part '' for a word by itself, 'begin', 'middle' or 'end' of one made of others */
  fits(flags, part, chain) {
    const { is } = this, has = (f) => !!f && (flags?.has(f) || chain.some((r) => r.next?.includes(f)));
    if (has(is.FORBIDDENWORD)) return false;
    if (flags?.has(is.NEEDAFFIX) && !chain.some((r) => !r.next?.includes(is.NEEDAFFIX))) return false;
    if (!part) return !has(is.ONLYINCOMPOUND);
    return has(is.COMPOUNDFLAG) || has(is[{ begin: 'COMPOUNDBEGIN', middle: 'COMPOUNDMIDDLE', end: 'COMPOUNDEND' }[part]]);
  }

  /** The word itself, or with an ending or a beginning taken off that it may have. */
  found(word, part = '') {
    for (const flags of this.entries(word)) if (this.fits(flags, part, [])) return true;
    for (const { stem, rule } of this.cut(word, true)) {
      for (const flags of this.entries(stem)) if (flags?.has(rule.flag) && this.around([rule]) && this.fits(flags, part, [rule])) return true;
      // An ending on an ending, as "work-er-s"
      for (const two of this.cut(stem, true)) {
        if (!two.rule.next?.includes(rule.flag)) continue;
        for (const flags of this.entries(two.stem)) if (flags?.has(two.rule.flag) && this.fits(flags, part, [two.rule, rule])) return true;
      }
    }
    for (const { stem, rule } of this.cut(word, false)) {
      for (const flags of this.entries(stem)) if (flags?.has(rule.flag) && this.around([rule]) && this.fits(flags, part, [rule])) return true;
      if (!rule.cross) continue;
      for (const end of this.cut(stem, true)) {
        if (!end.rule.cross || !this.around([rule, end.rule])) continue;
        for (const flags of this.entries(end.stem)) {
          if ((flags?.has(rule.flag) && flags.has(end.rule.flag) || (flags?.has(end.rule.flag) && end.rule.next?.includes(rule.flag))) && this.fits(flags, part, [rule, end.rule])) return true;
        }
      }
    }
    return false;
  }

  /** Some endings only go with a certain beginning: "ge-" and "-t" */
  around(rules) {
    const f = this.is.CIRCUMFIX;
    if (!f) return true;
    const n = rules.filter((r) => r.next?.includes(f)).length;
    return n === 0 || n === rules.length && n === 2;
  }

  * cut(word, suffix) {
    const map = suffix ? this.sfx : this.pfx, at = suffix ? word.at(-1) : word[0];
    for (const key of ['', at]) {
      for (const rule of map.get(key) || []) {
        const { add, strip, when } = rule;
        if (add.length >= word.length + strip.length || !(suffix ? word.endsWith(add) : word.startsWith(add))) continue;
        const stem = suffix ? word.slice(0, word.length - add.length) + strip : strip + word.slice(add.length);
        if (stem && (!when || when.test(stem))) yield { stem, rule };
      }
    }
  }

  /** Whether it is made of words that may stand together, as German likes them. */
  joined(word, part = 'begin', depth = 1) {
    if (depth >= MOST_PARTS) return false;
    for (let i = this.min; i <= word.length - this.min; i++) {
      const head = word.slice(0, i), tail = word.slice(i);
      if (!this.either(head, part)) continue;
      if (this.either(tail, 'end') || this.joined(tail, 'middle', depth + 1)) return true;
    }
    return false;
  }
  either(word, part) {
    return this.found(word, part) || this.found(word[0].toUpperCase() + word.slice(1), part);
  }

  /** Whether the word is right as it stands, with the capital letters that a sentence or a title may give it. */
  has(said) {
    let word = said;
    for (const [from, to] of this.iconv) if (word.includes(from)) word = word.replaceAll(from, to);
    if (word.length > LONGEST) return true;
    if (this.found(word)) return true;
    const low = word.toLowerCase(), title = low.slice(0, 1).toUpperCase() + low.slice(1);
    const all = word === word.toUpperCase() && word !== low;
    for (const form of all ? [low, title] : word === title ? [low] : []) if (this.found(form) && !this.keeps(form)) return true;
    if (!this.compounds || word.length < 2 * this.min) return false;
    return this.joined(low);
  }
  keeps(word) {
    const f = this.is.KEEPCASE;
    return !!f && this.entries(word).some((flags) => flags?.has(f));
  }
  /** Rude words and the like are right, and yet nobody is offered them. */
  offers(word) {
    const f = this.is.NOSUGGEST;
    return !f || ![word, word.toLowerCase()].some((w) => this.entries(w).some((flags) => flags?.has(f)));
  }
}

module.exports = { Hunspell };
