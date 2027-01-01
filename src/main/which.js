'use strict';
// Which one is meant when several things go by the same name: the Delete in the row of Invoice 3, the Save under
// Billing address, the Next page above the list or below it. A person sees that by what stands around them, so this
// goes by the same: rows, columns, headings, what has only just come up, and what the user has asked for.
const { pick, plain, holds, short, tidyName } = require('./outline');

const { labelRisk } = require('./risk');
const { deed } = require('./stakes');

const LINK = 50005, WORDS = 50020;
const FRESH_MS = 6000; // what came up after a press of his is news for that long
const MOST = 900; // things to number; no more than three digits

const left = (r) => r.x - r.w / 2, right = (r) => r.x + r.w / 2, top = (r) => r.y - r.h / 2, bottom = (r) => r.y + r.h / 2;

/** How far a text is from belonging to a thing: least when it holds it, then on its line, over it, and as a heading further off. Infinity when it can't. */
function distance(text, it) {
  if (text.w * text.h > it.w * it.h * 1.5 && holds(text, it)) return (text.w * text.h) / 1e9;
  const off = text.y - it.y, across = Math.min(right(text), right(it)) - Math.max(left(text), left(it));
  if (Math.abs(off) <= Math.max(6, Math.min(text.h, it.h) / 2)) return 1e3 + Math.max(0, -across) / 10;
  if (off < 0) return across > 0 ? 2e3 + top(it) - bottom(text) : 2.5e3 - off;
  return (across > 0 ? 3e3 : 2.5e3) + off * 1.5;
}
const LINE = 2e3, AROUND = 1e3; // below the first it is on the same line, or around it, and below the second around it

/** The things of `many` that belong to a text rather than to another one of its kind: a row's label, a heading, the name on a card. */
function owned(text, many, texts) {
  const kin = texts.filter((r) => r !== text && r.type === text.type && Math.abs(r.h - text.h) <= 4);
  const under = kin.filter((r) => Math.abs(left(r) - left(text)) <= 6 || Math.abs(r.x - text.x) <= 6), next = kin.filter((r) => Math.abs(r.y - text.y) <= 6);
  const its = many.filter((it) => {
    const far = distance(text, it);
    return !under.some((r) => distance(r, it) < far) && (far < LINE || !next.some((r) => distance(r, it) < far));
  });
  // The button over a list is next to its first row as well, but the one in that row is the row's own.
  const inside = its.filter((it) => distance(text, it) < AROUND), line = inside.length ? inside : its.filter((it) => distance(text, it) < LINE);
  // Three names with an X each, side by side: each X goes with the name next to it.
  const own = line.length > 1 ? line.filter((it) => !next.some((r) => distance(r, it) < distance(text, it))) : [];
  return own.length ? own : line.length ? line : its;
}

const dear = (name) => !!(labelRisk(name) || deed(name, {}));
const FILLERS = new Set('the a an of in on at for to my your this that and or with from by it is are please can could you me i up row line entry item list card section part group column box button link icon field tab one page window here there all new first last next open show click press select go'.split(' '));
const wordsIn = (s) => plain(s).split(' ').filter(Boolean);
const has = (whole, part) => !!part && ` ${whole} `.includes(` ${part} `);

/** Which texts a phrase is about, the surest first: called just that, with it in the name, or named in it. */
function mentioned(phrase, texts, own) {
  const p = plain(phrase), named = texts.map((r) => ({ r, name: plain(r.name) })).filter((t) => t.name && t.name !== own);
  const full = named.filter((t) => t.name === p);
  if (full.length) return { level: 3, texts: full.map((t) => t.r) };
  const some = named.filter((t) => t.name.length < 200 && has(t.name, p));
  if (some.length) return { level: 2, texts: some.map((t) => t.r) };
  const telling = (name) => name.split(' ').some((w) => (w.length > 2 || /^[^\x00-\x7f]/.test(w)) && !/^\d+$/.test(w) && !FILLERS.has(w));
  const inIt = named.filter((t) => has(p, t.name) && (telling(t.name) || /^\d{1,2} \d\d$/.test(t.name))); // 10:00
  return { level: 1, texts: inIt.map((t) => t.r) };
}

// "Delete the drafts, the signed one stays": what these words are about is named to be left alone, and points at nothing.
const SPARES = /\b(?:keep|leave|except(?: for)?|apart from|other than|without|not|never|don't|do not)\b[^,.;!?\n]*|[^,.;!?\n]*\b(?:stays?|remains?|is to stay|has to stay|must stay|can stay)\b/gi;
const unspared = (wish, name) => (/^(?:keep|leave|stay|don't|do not|not)\b/i.test(name) ? wish : wish.replace(/\u2019/g, "'").replace(SPARES, ' , '));

/**
 * The one of `many` that a phrase such as "Invoice 3" or "Wednesday 10:00" points at, or null.
 * @param said when the model wrote it for this very purpose  @param surely only what is called by its whole name counts, and no single word of it
 */
function pointed(phrase, many, texts, said, surely = false) {
  const own = plain(many[0].name), hit = mentioned(phrase, texts, own);
  const sets = hit.texts.map((text) => ({ text, its: owned(text, many, texts) })).filter((s) => s.its.length);
  let some = [];
  if (hit.level > 1) some = [...new Set(sets.flatMap((s) => s.its))];
  else if (sets.length) {
    some = many.filter((it) => sets.every((s) => s.its.includes(it)));
    if (!some.length && said) some = many.filter((it) => sets.some((s) => s.its.includes(it)));
  }
  if (!sets.length && !hit.texts.length && !surely) {
    // Not word for word: "the ACME one" for "ACME Ltd". A single telling word will do when it is at one of them only.
    const asked = wordsIn(phrase).filter((w) => w.length > 3 && !FILLERS.has(w) && !has(own, w));
    const by = texts.map((text) => ({ text, n: wordsIn(text.name).filter((w) => asked.includes(w)).length })).filter((t) => t.n && t.text.name.length < 120);
    const best = Math.max(0, ...by.map((t) => t.n));
    for (const t of by) if (t.n === best) sets.push({ text: t.text, its: owned(t.text, many, texts) });
    some = [...new Set(sets.flatMap((s) => s.its))];
  }
  if (some.length !== 1) return null;
  const by = sets.filter((s) => s.its.includes(some[0])).sort((a, b) => distance(a.text, some[0]) - distance(b.text, some[0]))[0].text;
  return { item: some[0], by, how: distance(by, some[0]) < LINE ? 'beside' : 'under' };
}

const NTH = { first: 1, '1st': 1, top: 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, fifth: 5, '5th': 5, sixth: 6, last: -1, bottom: -1 };
const JOINT = /\s+(?:(?:button|link|icon|field|box|checkbox|tab)\s+)?(?:(?:that is |which is )?(?:in|on|at|for|of|from|next to|beside|near|by|under|below|beneath|above|within|inside)|to the (?:left|right) of)\s+(?=\S)/gi;
const PLACE = /^(?:the\s+)?(?:(?:row|line|card|section|part|group|column|entry|item|table|list|heading)\s+(?:of|for|with|called|named|that says|saying)?\s*)?(?:the\s+)?["'“]?(.+?)["'”]?(?:\s+(?:row|line|card|section|part|group|column|entry|heading))?$/i;

const VERB = /(?:^|\s)(?:log|sign|turn|switch|check|opt|zoom|plug|fill|clock|dial|type|carry|go)$/i; // "Log in with Google" is no Log that stands in something
/** Whether "second Open" can be about these: several of one name, or of names that begin with it. The "First name" of a form is no first of its names. */
const inARow = (what, many) => many.length > 1 && many.every((r) => plain(r.name).startsWith(plain(what)));

/** "Delete in the row of Invoice 3" and "second Open" as { what, where } and { what, nth }, in the order in which they are worth trying. */
function split(name) {
  const ways = [], n = /^(?:the\s+)?(\w+)\s+(.+)$/i.exec(name), nth = n && NTH[n[1].toLowerCase()];
  if (nth) ways.push({ what: n[2], nth });
  for (const m of name.matchAll(JOINT)) {
    const what = name.slice(0, m.index).replace(/^the\s+/i, '').trim(), where = PLACE.exec(name.slice(m.index + m[0].length).trim())?.[1];
    if (what && where && !(VERB.test(what) && /^\s+(?:in|on)\s/i.test(m[0]))) ways.push({ what, where });
  }
  // "Remove Ann Berg": the button of that name that belongs to her, when nothing has all of it as its name.
  const deed = DEED.exec(name);
  if (deed && !ways.some((w) => w.where)) ways.push({ what: deed[1], where: PLACE.exec(deed[2])?.[1] || deed[2] });
  return ways;
}
const DEED = /^(remove|delete|dismiss|edit|rename|duplicate|copy|download|star|unstar|pin|unpin|mute|unmute|archive|snooze|expand|collapse|like|reply|entfernen|löschen|bearbeiten|supprimer|modifier|eliminar|editar|elimina|modifica|verwijderen|bewerken)\s+(\S.*)$/i;

const texted = (all) => [...all.notes, ...all.headings, ...all.items].filter((r) => r.name);
const said = (s, n = 30) => `“${short(tidyName(s), n)}”`;

/** The text that stands closest around a thing and around none of the others: what a person would tell it by. */
function anchor(it, many, texts) {
  const own = plain(it.name), others = many.filter((r) => r !== it);
  const near = texts.filter((t) => plain(t.name) !== own && t.name.length < 80 && !many.includes(t)).map((t) => ({ t, far: distance(t, it) })).filter((c) => c.far < 2.9e3).sort((a, b) => a.far - b.far).slice(0, 14);
  return near.find(({ t }) => {
    if (!/[\p{L}\p{N}]{2}/u.test(t.name) || texts.filter((o) => o.name === t.name).length !== 1) return false;
    const its = owned(t, [it, ...others], texts);
    return its.length === 1 && its[0] === it;
  })?.t || null;
}
/** The same as words: `beside “Invoice 3”`, or ''. */
function mark(it, many, texts) {
  const by = anchor(it, many, texts);
  return by ? `${distance(by, it) < LINE ? 'beside' : 'under'} ${said(by.name)}` : '';
}

const BOTH = /^(?:(?:go to )?(?:the )?(?:next|previous|prev|older|newer)(?: page| results?)?|back to (?:top|results|overview)|(?:load|show|view|see) (?:more|all))$/;
/** Whether they are one and the same thing in two places, such as the way to the next page above a list and below it. */
const twins = (many) => many.every((r) => r.type === LINK && r.url && r.url === many[0].url) || (many.length === 2 && many[0].type === many[1].type && BOTH.test(plain(many[0].name)) && plain(many[0].name) === plain(many[1].name) && Math.abs(many[0].y - many[1].y) > 60);

/** What came up after his last press and was not there before. */
function news({ pressed }, many) {
  if (!pressed?.was || Date.now() - pressed.at > FRESH_MS) return null;
  const some = many.filter((it) => !pressed.was.some((r) => r.type === it.type && r.name === it.name && Math.hypot(r.x - it.x, r.y - it.y) <= 8));
  return some.length === 1 ? some[0] : null;
}

/** The nearest one below the box that he has just filled in. */
function ofForm({ filled }, hwnd, many) {
  if (!filled || String(filled.hwnd) !== String(hwnd) || Date.now() - filled.at > 60e3) return null;
  // That very box once more, or its label: then the other one may be meant just as well.
  if (many.some((r) => Math.abs(r.y - filled.y) <= filled.h / 2 + 4 && (r.type === WORDS || Math.abs(r.x - filled.x) <= 8))) return null;
  const [a, b] = many.filter((r) => r.y > filled.y - Math.max(12, filled.h / 2)).map((r) => ({ r, far: Math.hypot(r.y - filled.y, (r.x - filled.x) / 3) })).sort((x, y) => x.far - y.far);
  return a && (!b || b.far > a.far * 1.5 + 30) ? a.r : null;
}

/**
 * The one of several that is meant.
 * @param many of the same name  @param where what the model said it stands at, or ''  @param all everything around them, see surroundings() in uia.js
 * @returns { item, why, mark, by }: `why` goes to the model, `mark` tells the user which one, `by` is the text that tells it from the others; or null when it takes somebody to decide
 */
function choose(bob, hwnd, many, all, { where = '', nth = 0 } = {}) {
  const texts = texted(all), done = (item, why) => ({ item, why, mark: mark(item, many, texts), by: anchor(item, many, texts) });
  if (nth) {
    const item = many.at(nth > 0 ? nth - 1 : nth);
    return item ? done(item, '') : null;
  }
  if (where) {
    const p = pointed(where, many, texts, true);
    return p && { item: p.item, by: p.by, why: '', mark: `${p.how} ${said(p.by.name)}` };
  }
  if (many.length === 1) return done(many[0], '');
  const fresh = news(bob, many);
  if (fresh) return done(fresh, 'the one that has just come up');
  // A wrong Delete, Pay or Send is worse than a question.
  const p = pointed(unspared(bob.wish || '', many[0].name), many, texts, false, dear(many[0].name));
  if (p) return { item: p.item, by: p.by, why: `the one ${p.how} ${said(p.by.name)}, going by the request`, mark: `${p.how} ${said(p.by.name)}` };
  const form = ofForm(bob, hwnd, many);
  if (form) return done(form, 'the one nearest to the box you filled in');
  if (twins(many)) return done(many[0], 'the first of two that do the same');
  return null;
}

/** All that is called `what` in these surroundings, by the usual rules. */
function called(all, what, options) {
  const hit = pick(all.items, [what], options);
  return hit ? { many: hit.many || [hit.item], near: hit.near, wanted: hit.wanted } : null;
}

/** Of several with that name the user is told which one it is: Click “Delete” beside “Invoice 3”? */
const saying = (question, by) => (question && by && !/” of “[^”]*”\?/.test(question) ? question.replace(/”\?(?=$| )/, `” ${by}?`) : question);

/** The ways to read a name: as it stands, and then with a place in it. */
const readings = (name) => [{ what: name, whole: true }, ...split(name)];

/**
 * The thing of this name in a window that he only reaches from the inside.
 * @returns the thing with its `mark`, { told } with what tells several of them apart, or null
 */
async function inWindow(bob, hwnd, name) {
  const all = await bob.uia.surroundings?.(hwnd);
  let told = null;
  for (const way of all ? readings(name) : []) {
    const some = called(all, way.what, { exact: way.whole });
    if (!some || (way.nth && !inARow(way.what, some.many))) continue;
    const one = choose(bob, hwnd, some.many, all, way);
    if (one) return { ...one.item, ...(some.many.length > 1 ? { mark: one.mark } : {}) };
    told ||= some.many.slice(0, 8).map((r) => mark(r, some.many, texted(all))).filter(Boolean).join(', ');
  }
  return told === null ? null : { told };
}

/** The words that stand before a box which has no name of its own, such as "City in Billing address". */
async function labelOf(bob, hwnd, names) {
  const all = await bob.uia.surroundings?.(hwnd), words = (s) => plain(s.replace(/[\s:*]+$/, ''));
  for (const name of all ? names : []) for (const way of readings(name)) {
    const many = all.notes.filter((r) => words(r.name) === words(way.what)), one = many.length && choose(bob, hwnd, many, all, way);
    if (one) return { label: one.item, items: all.items };
  }
  return null;
}

module.exports = { saying, inWindow, inARow, labelOf, split, choose, called, mark, anchor, texted, pointed, owned, distance, MOST };
