'use strict';
// "Misty Lane" when they said "Misty Lake": the neighbour of what was asked for is about to be pressed or put in, and the one they
// named is there as well. That is told before anything happens, once for each name; who means it presses it again. Nothing is
// asked of the model for it, and Windows is only asked when the words alone are odd already.
const { plain, short } = require('../outline');

const COUNT = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve'.split(' ').map((w, i) => [w, String(i)]));
const DAYS = /^(?:mon|tues|wednes|thurs|fri|satur|sun)day$/, MONTHS = /^(?:january|february|march|april|may|june|july|august|september|october|november|december)$/;
// Then a neighbour may be just what they want.
const LOOSE = /\b(?:similar|something like|or (?:so|similar)|the (?:next|one) (?:after|before|below|above|beside)|day (?:after|before)|instead|other than|not the|except|every ?(?:one|thing)?|all|each|any|between)\b/i;
const SHIFTS = /\b(?:later|earlier|tomorrow|next day)\b/i; // then the day is not the one that they named
const PLURAL = /^(?:s|es|ed|ing|d|er)$/;

const tokens = (s) => plain(String(s)).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => COUNT[w] ?? w);
/** What it is called, without what stands behind it: "Kestrel Bank: your statement". */
const head = (s) => String(s).split(/\s*(?:[:|\u2013\u2014\n]|,\s| - )\s*/)[0].slice(0, 80);
const inside = (part, all) => part.length > 0 && all.some((_, i) => part.every((w, k) => all[i + k] === w));

/** How many letters have to change. Two at most count. */
function apart(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const kin = (a, b) => a.startsWith(b) ? PLURAL.test(a.slice(b.length)) : b.startsWith(a) && PLURAL.test(b.slice(a.length));

/**
 * What they said that this comes so near to, or null.
 * @returns { said: the words in the request, sure: it needs no second look at the screen: another number of the same thing, another weekday }
 */
function near(name, request) {
  if (!name || !request || LOOSE.test(request)) return null;
  const own = tokens(head(name)), all = tokens(request);
  if (!own.length || own.length > 6 || inside(own, all)) return null;
  if (own.length > 1) for (let i = 0; i + own.length <= all.length; i++) {
    const there = all.slice(i, i + own.length), odd = own.map((w, k) => [w, there[k]]).filter(([a, b]) => a !== b);
    if (odd.length !== 1) continue;
    const [[a, b]] = odd, digits = /^\d+$/.test(a) && /^\d+$/.test(b);
    if (digits && own.some((w) => /^(?:am|pm|uhr|clock)$/.test(w))) continue; // an end has another hour than the beginning
    if (kin(a, b) || (!digits && /^\d/.test(a) !== /^\d/.test(b)) || all.includes(a)) continue; // they have said this as well: "from 3 months to 6 months"
    if (!digits && own.filter((w) => w.length > 2 && w !== a).length < 1) continue;
    return { said: there.join(' '), sure: digits };
  }
  const [one] = own;
  if (own.length === 1 && one.length > 4) {
    const kind = !SHIFTS.test(request) && [DAYS, MONTHS].find((re) => re.test(one)), others = kind && [...new Set(all.filter((w) => kind.test(w)))];
    if (others?.length) return others.length === 1 ? { said: others[0], sure: true } : null;
    const like = all.find((w) => w.length > 4 && w !== one && !kin(w, one) && apart(w, one) <= 2);
    if (like) return { said: like, sure: false };
  }
  // “German (auto)” and there is “German” too.
  for (let n = own.length - 1; n > 0; n--) {
    const more = own.slice(n), first = own.slice(0, n);
    if (first.join('').length > 3 && inside(first, all) && more.every((w) => w.length > 2 && !all.includes(w))) return { said: first.join(' '), sure: false, whole: true };
  }
  return null;
}

class Beside {
  constructor() {
    this.told = new Set();
  }

  /** @param name what is about to be pressed, or the choice put into a box  @param into the box, when it is one  @throws when they plainly named its neighbour */
  async check(bob, name, { into = '' } = {}) {
    const request = bob.goal?.words() || '', key = plain(`${into} ${name}`), hit = this.told.has(key) ? null : near(name, request);
    if (!hit || (into && !hit.sure)) return;
    let there = '';
    if (!into) {
      const list = await Promise.resolve(bob.uia.outline?.(bob.input.foreground(), { patience: 400 })).catch(() => null), items = list?.items || [], top = items.some((r) => r.front) ? items.filter((r) => r.front) : items;
      const fits = top.filter((r) => r.name && plain(r.name) !== plain(name)).find((r) => { const t = tokens(hit.whole ? r.name : head(r.name)); return t.join(' ') === hit.said; });
      if (!fits || bob.unsaved?.used.has(plain(fits.name))) return; // it isn't there, or it has had its turn
      there = fits.name;
    }
    this.told.add(key);
    const what = into ? `“${short(name, 60)}” was not put into “${short(into, 40)}”` : `“${short(name, 60)}” was not pressed`;
    throw Object.assign(new Error(`${what}: they said “${hit.said}”${there ? `, and “${short(there, 60)}” is there too` : ''}. Take that one. If you do mean this one, do it again`), { pushedBack: true });
  }
}

module.exports = { Beside, near };
