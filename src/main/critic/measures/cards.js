'use strict';
// What is measurably wrong with a deck of study cards: what an expert would throw out at first sight, and what the notes do not
// say. A false alarm costs a turn and spoils good cards, so each check only speaks up where it is nearly certain.
const { read, plain, gaps } = require('../../craft/cards/deck');
const { stem, split, EMPTY } = require('../../memory/words');

const words = (s) => plain(s).toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+/gu) || [];
const LITTLE = new Set('the a an of in on at to and or but is are was were be been by for with from as it its this that these those which who what when where why how does do did can could would will has have had not no than then so if into between about each every one two many much der die das den dem des ein eine einen einem einer und oder ist sind war waren wird werden wie was wer wo warum welche welcher welches von im in am zu mit für auf aus bei le la les un une des du de et ou est sont dans par pour que qui el los las y o es son en con por'.split(' '));
const key = (s) => words(s).filter((w) => !LITTLE.has(w) && !EMPTY.has(w)).map(stem);
const NUMBER = { ten: 10, fifteen: 15, twenty: 20, 'twenty-five': 25, thirty: 30, forty: 40, fifty: 50, sixty: 60, hundred: 100, five: 5, six: 6, seven: 7, eight: 8, nine: 9, three: 3, four: 4, two: 2, twelve: 12 };

/** How much two questions have in common. */
const alike = (a, b) => { const both = a.filter((w) => b.includes(w)).length; return both < 2 && Math.max(a.length, b.length) > 1 ? 0 : both / Math.min(a.length, b.length); };

/** How many they asked for: { n, add } or null. "Chapter 3" and "20 pages" are none. */
function asked(request) {
  const m = new RegExp(`\\b(?:(about|around|roughly|at least|up to|at most|some)\\s+)?(\\d{1,3}|${Object.keys(NUMBER).sort((a, b) => b.length - a.length).join('|')})\\s+(more\\s+)?(?:(?!pages?|slides?|chapters?|units?|minutes?|days?|weeks?|parts?|decks?|sub)[\\p{L}-]+\\s+){0,3}?(?:cards?|flash ?cards?|questions?|clozes?|more)\\b`, 'iu').exec(request || '');
  if (!m) return null;
  const n = Number(m[2]) || NUMBER[m[2].toLowerCase()];
  return n ? { n, add: !!m[3] || /\badd\b/i.test(request) || /more$/i.test(m[0]), loose: !!m[1] } : null;
}

const YES = /^(?:yes|no|true|false|ja|nein|oui|non|s[ií]|wahr|falsch|vrai|faux)\b[.,!]?(?:\s|$)/i, ASKS_YES = /^(?:is|are|was|were|does|do|did|can|could|has|have|will|would|should|true or false|ist|sind|hat|kann|est-ce)\b/i;
const LIST = /^(?:(?:name|list|give|state|enumerate|nenne|nennen sie)\b.*\b(?:two|three|four|five|six|seven|eight|nine|ten|\d+|all|the|zwei|drei|vier|fünf|sechs|sieben)\b.*(?:s|e|en|a)\b|what are the (?:two|three|four|five|six|seven|eight|nine|ten|\d+|main|different|various)\b|(?:which|what) (?:three|four|five|six|seven|eight|nine|ten|\d+)\b)/i;
const ORPHAN = /^(?:what|why|how|when|where|who|which)\s+(?:(?:does|do|did|is|are|was|were|can|has|would)\s+)?(?:it|they|this|these|those|he|she|them|that)\b(?!\s+(?:mean|take|necessary|possible|important|useful|true|called)\s+(?:to|that|when|if|for|by|a\b|the\b))|\b(?:this|the above|the following|the previous|the given) (?:process|concept|text|passage|chapter|notes?|figure|slide|page|table|author|diagram|section|example)\b|\baccording to (?:the|this|your) (?:text|notes?|slides?|author|passage|lecture)\b/i;
const several = (a) => {
  const t = plain(a), n = words(t).length;
  if (/\\[([]/.test(a) && n < 30) return false;
  return (t.match(/;/g) || []).length >= 2 || (t.match(/(?:^|\s)(?:\d[.)]|[-•])\s+\S/g) || []).length >= 2 || (t.match(/[.!?]\s+\p{Lu}/gu) || []).length >= 2 || ((t.match(/,/g) || []).length >= 3 && n >= 6) || /<br>.*<br>/i.test(a) || (a.match(/\n/g) || []).length >= 2;
};
const which = (list) => `${list.slice(0, 4).map((c) => `“${plain(c.q).replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/g, '$1').slice(0, 60)}”`).join(', ')}${list.length > 4 ? ` and ${list.length - 4} more` : ''}`;

/** The numbers that stand right before a word: "3 Na+" gives ["na", "3"]. */
const amounts = (text) => { const l = words(text); return l.flatMap((w, i) => (i && /^\d+$/.test(l[i - 1]) && !/^\d/.test(w) && !LITTLE.has(w) ? [[w, l[i - 1]]] : [])); };
/** For each word of the notes that has an amount somewhere, every number in the sentences that it is in. */
function measured(text) {
  const out = new Map(amounts(text).map(([w]) => [w, new Set()]));
  for (const line of plain(text.replace(/\n+/g, ' \u0001 ')).split(/[.!?]\s|\u0001/)) {
    const all = words(line), some = all.map((w) => (/^\d+$/.test(w) ? w : String(NUMBER[w] || ''))).filter(Boolean);
    for (const w of all) if (out.has(w)) for (const n of some) out.get(w).add(n);
  }
  return out;
}

/** The part of a card that the notes do not know: numbers count one by one, words only when most of them are missing. */
function unbacked(c, notes) {
  const answer = c.kind === 'cloze' ? c.q.replace(/\{\{c\d+::([\s\S]*?)(?:::[^{}]*)?\}\}/g, '$1') : `${c.q} ${c.a}`, text = plain(answer);
  if (/\\\(/.test(answer)) return false; // formulas are written in many ways
  const own = words(text), nums = own.filter((w) => /^\d{2,}$/.test(w));
  if (nums.some((n) => !notes.digits.has(n) && !notes.joined.includes(n))) return true;
  // "5 Na+" where the notes only ever say "3 Na+". With numbers in the question it may be a sum, which has a result of its own.
  if (c.kind === 'cloze' || !/\d/.test(plain(c.q))) for (const [w, n] of amounts(c.kind === 'cloze' ? text : c.a)) if (notes.amounts.has(w) && !notes.amounts.get(w).has(n)) return true;
  const keys = [...new Set(key(text).filter((w) => w.length > 3 && !/^\d/.test(w)))];
  if (keys.length < 4) return false;
  const known = keys.filter((w) => notes.stems.has(w) || notes.heads.has(w.slice(0, 5))).length;
  return known / keys.length < 0.4;
}

function measure({ request = '', source, ready = {} }) {
  const { cards, errors, decks } = read(source), out = [];
  if (errors.length || !cards.length) return [{ what: 'the deck cannot be read', fix: errors[0] || 'Write some cards.', grave: true }];
  const find = (list, what, fix, grave) => { if (list.length) out.push({ what: `${what}: ${which(list)}`, fix, grave }); }, some = Math.max(2, cards.length * 0.12), qa = cards.filter((c) => c.kind !== 'cloze'), cl = cards.filter((c) => c.kind === 'cloze');

  const seen = [], twins = [], same = (w) => (w === 'made' ? 'make' : w);
  for (const c of cards) {
    const own = c.kind === 'cloze' ? [] : key(c.a), k = [...new Set(key(c.kind === 'cloze' ? c.q.replace(/\{\{c\d+::|::[^{}:]*\}\}|\}\}/g, ' ') : c.q).filter((w) => !own.includes(w)).map(same))], a = c.kind === 'cloze' ? gaps(c.q).parts.filter((p) => p.n).map((p) => words(p.text).join(' ')).join('|') : words(c.a).join(' '), whole = words(c.q).join(' ');
    if (seen.some((s) => s.whole === whole || (s.a === a && a && k.length && s.k.length && alike(k, s.k) >= (/^[\d ]*$/.test(a) ? 0.9 : 0.65)))) twins.push(c);
    seen.push({ k, a, whole });
  }
  find(twins, `${twins.length} ${twins.length === 1 ? 'card asks' : 'cards ask'} what another card asks already`, 'Take them out or ask for something else.', true);
  const long = qa.filter((c) => words(c.a).length > 28 && !/\\\(|\\\[/.test(c.a)), wide = qa.filter((c) => { const n = words(c.a).length; return n > 18 && n <= 28 && !/\\\(/.test(c.a); });
  find(long, `${long.length} ${long.length === 1 ? 'answer is' : 'answers are'} far too long`, 'Keep the core in A, under 15 words, and move the rest to E, or make two cards.', long.length >= some);
  if (wide.length > cards.length * 0.2) find(wide, `${wide.length} answers are rather long`, 'Say the core in under 15 words; what explains it goes to E.', false);
  const many = qa.filter((c) => !long.includes(c) && several(c.a));
  find(many, `${many.length} ${many.length === 1 ? 'card holds' : 'cards hold'} several facts`, 'One card for each fact.', many.length >= some);
  const lists = qa.filter((c) => LIST.test(plain(c.q)) && !many.includes(c) && !long.includes(c) && /,|;|\band\b|\bund\b|\n/.test(c.a));
  find(lists, `${lists.length} ${lists.length === 1 ? 'card asks' : 'cards ask'} for a list`, 'Ask for each member by its role, or make a sentence with gaps c1, c2, c3.', lists.length >= some);
  const yes = qa.filter((c) => YES.test(plain(c.a)) || (ASKS_YES.test(plain(c.q)) && words(c.a).length <= 1 && YES.test(plain(c.a))));
  find(yes, `${yes.length} yes-or-no ${yes.length === 1 ? 'card' : 'cards'}`, 'Ask what, why, how or which instead.', yes.length >= some);
  const gives = qa.filter((c) => {
    if (c.kind === 'both') return false;
    const a = words(c.a), q = words(c.q), t = ` ${q.join(' ')} `;
    return a.length && a.length < 5 && !a.every((w) => LITTLE.has(w) || w.length < 2) && !/\\\(/.test(c.a) && t.includes(` ${a.join(' ')} `) && !/\bor\b|\boder\b|\bou\b|\bo\b/i.test(plain(c.q));
  });
  find(gives, `${gives.length} ${gives.length === 1 ? 'question gives' : 'questions give'} the answer away`, 'Ask without the words of the answer.', true);
  const orphan = qa.filter((c) => ORPHAN.test(plain(c.q)));
  find(orphan, `${orphan.length} ${orphan.length === 1 ? 'question' : 'questions'} nobody understands without the notes`, 'Name the thing instead of “it” or “the text”.', true);
  const holes = (c) => gaps(c.q).parts.filter((p) => p.n), rest = (c) => gaps(c.q).parts.filter((p) => typeof p === 'string').join(' ');
  const trivial = cl.filter((c) => holes(c).some((h) => { const w = words(h.text); return w.length && w.every((x) => LITTLE.has(x)) && !w.every((x) => /^\d+$/.test(x) || /^(?:one|two|not|no)$/.test(x)); }));
  find(trivial, `${trivial.length} ${trivial.length === 1 ? 'gap hides a word' : 'gaps hide words'} without meaning`, 'Hide the term, the cause or the number.', true);
  const whole = cl.filter((c) => { const h = Math.max(...holes(c).map((x) => words(x.text).length)), r = words(rest(c)).length; return h > 12 || (key(rest(c)).length === 0 && !/\\\(/.test(c.q)) || (h > 6 && h > r); });
  find(whole, `${whole.length} ${whole.length === 1 ? 'gap hides' : 'gaps hide'} nearly the whole sentence`, 'Hide one term and leave enough to know what is meant.', true);
  const crowded = cl.filter((c) => new Set(holes(c).map((h) => h.n)).size > 4);
  find(crowded, `${crowded.length} ${crowded.length === 1 ? 'sentence has' : 'sentences have'} more than four gaps`, 'Split it.', false);
  const thin = qa.filter((c) => !words(c.a).length && !/[^\s\w]/.test(c.a));
  find(thin, 'answers without words', 'Write the answer.', true);

  if (ready.notes && ready.notes.length > 200) {
    const stems = new Set(key(ready.notes)), heads = new Set([...stems].filter((w) => w.length >= 5).map((w) => w.slice(0, 5))), all = words(ready.notes);
    // Written in another language than the notes, which they may well have asked for, words cannot be compared.
    const share = cards.filter((c) => key(plain(c.q)).filter((w) => stems.has(w) || heads.has(w.slice(0, 5))).length === 0).length / cards.length;
    if (share < 0.6) {
      const said = { stems, heads, amounts: measured(ready.notes), digits: new Set(all.filter((w) => /^\d+$/.test(w))), joined: all.filter((w) => /\d/.test(w)).join(' ') }, loose = cards.filter((c) => unbacked(c, said));
      find(loose, `${loose.length} ${loose.length === 1 ? 'card says' : 'cards say'} what is not in the notes`, 'Take out what the notes do not say, numbers above all, or word it as they do.', true);
    }
    const PAGE = /\b(page|slide|p\.?)\s*(\d+)/gi, places = [...ready.notes.matchAll(/^\[([^\]\n]*[\p{L}\p{N}][^\]\n]*)\]/gmu)];
    const marks = [...ready.notes.matchAll(/^\[((?:page|slide) \d+)/gm)].map((m) => m[1].toLowerCase());
    if (marks.length) {
      const there = new Set(marks), made = cards.filter((c) => { const m = [...c.s.matchAll(PAGE)]; return m.some(([, kind, n]) => !there.has(`${/^s/i.test(kind) ? 'slide' : 'page'} ${n}`)); });
      find(made, `${made.length} ${made.length === 1 ? 'card names a page' : 'cards name pages'} that the notes do not have`, 'Copy the place from the [brackets], or leave S out.', true);
    } else {
      // Notes without pages, such as a text file, have headings at most.
      const known = new Set([...stems, ...key((ready.files || []).map((f) => f.split(/[\\/]/).pop()).join(' '))]), text = ready.notes.toLowerCase();
      const made = cards.filter((c) => { const k = key(c.s); return [...c.s.matchAll(PAGE)].some(([m]) => !text.includes(m.toLowerCase())) || (k.length && !k.some((w) => known.has(w))); });
      find(made, `${made.length} ${made.length === 1 ? 'card names a place' : 'cards name places'} that the notes do not have`, places.length ? 'Copy the heading from the [brackets], or leave S out.' : 'These notes have neither pages nor headings: leave S out.', true);
    }
    if (places.length) {
      const none = cards.filter((c) => !c.s);
      if (none.length > cards.length * 0.3) out.push({ what: `${none.length} cards do not say where in the notes they come from`, fix: 'Add S: with the place from the [brackets].', grave: false });
    }
  }
  const want = asked(request), had = ready.count || 0;
  if (want && !want.add && Math.abs(cards.length - want.n) > Math.max(want.loose ? 3 : 1, want.n * (want.loose ? 0.25 : 0.1))) out.push({ what: `${want.n} cards were asked for, there are ${cards.length}`, fix: cards.length < want.n ? 'Add some.' : 'Keep the most important ones.', grave: Math.abs(cards.length - want.n) > want.n * 0.3 });
  if (want?.add && had && Math.abs(cards.length - had - want.n) > 1) out.push({ what: `${want.n} more were asked for, and there are ${cards.length - had} more than before`, fix: 'Add exactly as many as they asked for, and keep the old ones.', grave: true });
  if (!want && cards.length > 90 && !had) out.push({ what: `${cards.length} cards are more than anybody learns from one lecture`, fix: 'Keep what matters most, 15 to 40.', grave: false });
  if (/\bcloze\b/i.test(request) && cl.length < cards.length * 0.5) out.push({ what: 'cloze was asked for, but most cards are questions', fix: 'Write them as C: sentences.', grave: true });
  if (/\bboth (?:ways|directions)\b|\breversed\b/i.test(request) && !/\b(?:not|no|without|remove|only)\b/i.test(request) && !cl.length && cards.filter((c) => c.kind === 'both').length < cards.length * 0.5) out.push({ what: 'both directions were asked for, but most cards go one way', fix: 'Write both: yes below A: where the two go one to one.', grave: true });
  if (decks.length === 1 && cards.length > 30) out.push({ what: 'a long deck in one piece', fix: 'Make parts with deck: Name::Part.', grave: false });
  if (new Set(decks.map((d) => d.split('::')[0].toLowerCase())).size > 1) out.push({ what: 'the decks do not begin with the same name', fix: 'Write deck: Name::Part, with one Name for all.', grave: false });
  return out;
}

module.exports = {
  measure, asked,
  rubric: `You are a strict teacher who uses spaced repetition every day, and you read each card as if it came up alone in three months.
Is every statement right, and with notes: does it stand in them? Is there one right answer, and would you know which one is wanted? One fact each, short answers, gaps on what carries the meaning? Are the main ideas of the matter all there, in proportion, with why and how and not only names and dates? Do things that are easily mixed up have a card that sets them apart? Formulas right, numbers with units? Does each question stand by itself, without giving away the answer?
Write under "wrong" the numbers of the cards that fail and why. Under 8 means that you would not learn from this deck yourself.`,
};
