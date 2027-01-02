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
// "Three nights from May 5" ends on May 8, and "14:00 for half an hour" at 14:30: such an end is reckoned and not misread.
const LASTS = /\b(?:nights?|days|weeks?|months?|fortnight|weekend|hours?|minutes?|mins?|hrs?)\b/i, DATED = /\d{1,2}[:.]\d{2}|\d[/.-]\d/;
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
  if (LASTS.test(request) && (DATED.test(name) || own.some((w) => DAYS.test(w) || MONTHS.test(w)))) return null;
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

const parts = (name) => /^(\S+) (.+)$/.exec(plain(name || '')) || [];
// "Mute these two but not that": what comes behind the "not" is not to be pressed at all.
const wanted = (request) => tokens(request.split(/\b(?:but not|not|except|without)\b/i)[0]), OPEN = /\b(?:all|every\w*|each|any|others?|rest|too|also|first|instead|similar)\b/i;
/** "Mute Newsletter", when they said "mute" but never "Newsletter". */
function strays(name, request) {
  const [, verb, rest] = parts(name), all = wanted(request);
  return !!rest && all.includes(verb) && !inside(tokens(rest), all) && !OPEN.test(request);
}
/** Then the same button for something that they did name, if one of these is still to come. */
function sibling(name, request, items) {
  const all = wanted(request), [, verb] = parts(name);
  const meant = items.map((r) => ({ name: r.name, said: parts(r.name)[1] === verb ? parts(r.name)[2] : '' })).filter((x) => x.said.length > 2 && inside(tokens(x.said), all));
  return meant.at(-1) || null;
}

// "Archive Tom's mails, but not the one with the tickets": Archive in the row with the tickets is the one thing not to press.
const STAYS = /(?:\b(?:but not|not|except(?: for)?|apart from|other than|leave|keep|spare|without)\s+(?:the one|the (?:mail|message|file|photo|picture|note|row|entry|item|order|booking|event)|that one|the)?\s*(?:with|from|about|for|called|named|of|that says|saying|on)?\s*(?:the |my |our )?)([^,.;!?\n]{3,40})/gi;
const TAKES_OFF = /^(?:(?:archive|delete|remove|erase|trash|cancel|decline|unsubscribe|discard|move|mark|hide|clear|send|approve|accept|pay|print|select)\b.*?)(?:\s(?:in|for|beside|at|from|of|next to)\s+|\s+)(.+)$/i;
const DULL = new Set('this that these those them they with from about when where what which else first last yet anything everything nothing alone open there here only just time more than also other others rest mail mails message messages file files photo photos picture pictures note notes'.split(' '));
/** The words with which they said that this one is to be left alone, or ''. */
function spares(name, request) {
  const row = tokens(TAKES_OFF.exec(name)?.[1] || '');
  if (!row.length) return '';
  for (const m of String(request).replace(/[‘’]/g, "'").matchAll(STAYS)) {
    const own = tokens(m[1].split(/\b(?:and|but|then)\b/i)[0]).filter((w) => w.length > 3 && !DULL.has(w)), before = tokens(request.slice(0, m.index));
    // What they named before as well tells none of them apart: "Tom's mails, but not Tom's tickets".
    const tell = own.filter((w) => !before.some((b) => b === w || kin(b, w)));
    if (tell.length && tell.every((w) => row.some((r) => r === w || kin(r, w)))) return m[0].trim();
  }
  return '';
}

class Beside {
  constructor() {
    this.told = new Set();
  }

  /** @param name what is about to be pressed, or the choice put into a box  @param into the box, when it is one  @throws when they plainly named its neighbour */
  async check(bob, name, { into = '' } = {}) {
    const request = bob.goal?.words() || '', key = plain(`${into} ${name}`);
    if (!request || this.told.has(key)) return;
    const stays = into ? '' : spares(name, request);
    if (stays) {
      this.told.add(key);
      throw Object.assign(new Error(`“${short(name, 60)}” was not pressed: they said “${short(stays, 60)}”, and that looks like the one that is to stay. Leave it out and go on with the others. If it is not what they meant, do it again`), { pushedBack: true });
    }
    const hit = near(name, request), what = into ? `“${short(name, 60)}” was not put into “${short(into, 40)}”` : `“${short(name, 60)}” was not pressed`;
    let { said } = hit || {}, there = '';
    if (into) {
      if (!hit?.sure) return;
    } else {
      if (!hit && !strays(name, request)) return; // as nearly always, and Windows need not be asked
      const list = await Promise.resolve(bob.uia.outline?.(bob.input.foreground(), { patience: 400 })).catch(() => null), items = (list?.items || []).filter((r) => r.name), top = items.some((r) => r.front) ? items.filter((r) => r.front) : items;
      const left = top.filter((r) => !bob.unsaved?.used.has(plain(r.name))); // who had its turn is not meant any more
      const same = hit && left.find((r) => plain(r.name) !== plain(name) && tokens(hit.whole ? r.name : head(r.name)).join(' ') === said), kin = !same && strays(name, request) && sibling(name, request, left);
      there = same?.name || kin?.name;
      if (!there) return;
      if (kin) said = kin.said;
    }
    this.told.add(key);
    throw Object.assign(new Error(`${what}: they said “${said}”${there ? `, and “${short(there, 60)}” is there too` : ''}. Take that one. If you do mean this one, do it again`), { pushedBack: true });
  }
}

module.exports = { Beside, near, spares };
