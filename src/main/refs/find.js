'use strict';
// Finds the pictures for a board: asks the collections at the same time, throws out what does not belong there, and puts
// first what is about the thing itself, large, and well made. No collection can hold up the others.
const { tellers, wordsOf, stem } = require('./words');

const LINGER_MS = 900; // once there is enough for a board, so long the others may still take
const ENOUGH = 14, EACH = 3; // of one author, or a row of pictures of the same moment

// Neither Commons nor a tag of a stranger's knows what somebody would rather not see at breakfast.
const UNSEEMLY = /\b(?:nudes?|nudity|naked|topless|bottomless|porn\w*|sexual\w*|sex|erotic\w*|erotica|hentai|fetish\w*|bdsm|bondage|masturbat\w*|ejaculat\w*|orgasm\w*|penis(?:es)?|phallus|scrotum|testicles?|vagina\w*|vulva\w*|labia|genital\w*|genitalia|nipples?|breasts?(?! (?:cancer|plate|stroke|feeding awareness))|buttocks|pubic|prostitut\w*|striptease|strippers?|playboy|lingerie|nsfw|corpses?|cadavers?|autops(?:y|ies)|decapitat\w*|beheading\w*|mutilat\w*|dismember\w*|gore|wounds?|gangrene|necrosis|tumou?rs?|suicides?|lynch\w*|executions?|massacres?|genocide|holocaust|atrocit(?:y|ies)|dead bod(?:y|ies)|human remains|roadkill|swastikas?|nazi\w*|ku klux klan|slaughter\w*|torture\w*)\b/i;
const FOOD = /\b(?:chicken|duck|turkey|goose|robin|breasted)\b/i;
/** May everybody see it? Judged by all the words that its collection has about it. */
const seemly = (x) => !UNSEEMLY.test(FOOD.test(x.marks) ? x.marks.replace(/\bbreasts?\b/gi, '') : x.marks);

// What turns up for every word, and shows the thing to nobody.
const DULL = /\b(?:logos?|icons?|coats? of arms|flags?|maps?|location|locator|distribution|range map|diagrams?|charts?|graphs?|screenshots?|scans?|title page|cover page|page \d+|text|signatures?|autographs?|seals? of|emblems?|insignia|qr codes?|barcodes?|spectrum|phylogen\w+|cladogram|taxobox|wikiquote|disambig\w*|button|template|stub|audio|sound|video|newspapers?|documents?|letters? (?:from|to)|certificates?|receipts?|patents?|sheet music|census|plaques?|signs? (?:for|at|in)|grave(?:s|stones?)?|tombstones?|x-?rays?|micrographs?|ct scan|mri|dead|skeletons?|specimens?|stamps? of)\b/i;

/** How well a hit fits, from 0 on. Below LEAST it is about something else. */
const LEAST = 2;
function fit(x, all) {
  const inside = (text) => { const has = new Set(wordsOf(text).map(stem)); return all.filter((w) => has.has(w) || (w.length > 5 && [...has].some((h) => h.length > 7 && h.includes(w)))).length / all.length; };
  const title = inside(x.title), any = inside(x.marks), head = all.at(-1), has = new Set(wordsOf(x.marks).map(stem));
  let n = title * 4 + any * 3 + (has.has(head) ? 1 : 0);
  // An encyclopedia's own picture of it need not say again what it shows.
  if (x.told) n = Math.max(n, x.at === 0 ? 7 : 3);
  if (x.fine) n += 1.6;
  const small = Math.min(x.w || 800, x.h || 800);
  n += small >= 1400 ? 0.8 : small >= 700 ? 0.4 : small && small < 330 ? -2 : 0;
  const shape = x.w && x.h ? x.w / x.h : 1.4;
  if (shape > 2.6 || shape < 0.42) n -= 1.6;
  if (/^(?:img|dsc|dscn|p\d|pict|image|photo|untitled|\d)[\s_\-\d]*$/i.test(x.title)) n -= 0.5;
  return n - Math.min(1.2, x.at * 0.035);
}
/** "Axolotl 1", "Axolotl 2 (cropped)": the same thing once more. */
const paper = (x) => x.kind === 'drawing'; // of a drawing that is kept in a book the scan is the picture
const same = (x) => `${x.author}|${x.title.toLowerCase().replace(/\(.*?\)|\d+|cropped|edit|crop|restored|version|[^\p{L} ]/gu, ' ').replace(/\s+/g, ' ').trim()}`;
const place = (x) => x.page.toLowerCase().replace(/^https:\/\/(?:www\.|m\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, '');

/**
 * The best of them first, no two alike, not too many of one hand, and the collections by turns.
 * @param main what they are to be about, or several that would all do  @param asked the words the user has used, which excuse a dull thing asked for by name
 */
function rank(hits, main, { kind = '', asked = main, loose = false } = {}) {
  const mains = [main].flat().map(tellers), seen = new Set(), about = (x) => `${x.title} ${x.cats.join(' ')}`.replace(paper(x) ? /\b(?:scans?|title page|cover page|page \d+|text|stamps? of|letters? from)\b/gi : /$^/, ''), wanted = (x) => !DULL.test(about(x)) || (DULL.test(asked) && !/screenshot/i.test(x.title));
  const good = hits.filter((x) => x && x.small && x.page && seemly(x) && wanted(x) && (!kind || x.kind === kind))
    .map((x) => ({ ...x, score: Math.max(...mains.map((all) => fit(x, all))) })).filter((x) => loose || x.score >= LEAST).sort((a, b) => b.score - a.score);
  const by = new Map(), twins = new Map(), out = [], rest = [];
  for (const x of good) {
    const at = place(x), twin = same(x), who = x.author === 'Unknown author' ? x.id : x.author;
    if (seen.has(at) || seen.has(x.id)) continue;
    seen.add(at).add(x.id);
    if ((by.get(who) || 0) >= EACH || (twins.get(twin) || 0) >= 1) { rest.push(x); continue; }
    by.set(who, (by.get(who) || 0) + 1);
    twins.set(twin, (twins.get(twin) || 0) + 1);
    out.push(x);
  }
  return [...out, ...rest];
}

/** Which one stands large at the top: broad, large and good, among the best. */
function lead(list) {
  const can = list.slice(0, 8).map((x, i) => ({ x, n: (x.w && x.h ? (x.w / x.h > 1.15 && x.w / x.h < 2 ? 2 : x.w / x.h < 0.8 ? -1.2 : 0.5) : 0) + (x.fine ? 1 : 0) + (x.w > 1400 ? 0.7 : x.w && x.w < 800 ? -1.5 : 0) + (x.told && x.at === 0 ? 1.4 : 0) - i * 0.22 }));
  const [best] = can.sort((a, b) => b.n - a.n);
  return best ? [best.x, ...list.filter((x) => x !== best.x)] : list;
}

/** Waits for all, but not for long once there is enough. @param tries promises of lists @param enough(all so far) */
function together(tries, enough, signal, linger = LINGER_MS) {
  return new Promise((resolve, reject) => {
    const hits = [], faults = [];
    let open = tries.length, timer = null;
    const end = () => (clearTimeout(timer), signal?.removeEventListener('abort', off), resolve({ hits, faults }));
    const off = () => (clearTimeout(timer), reject(Object.assign(new Error('stopped'), { code: 'stopped' })));
    if (signal?.aborted) return off();
    signal?.addEventListener('abort', off, { once: true });
    if (!open) return end();
    for (const t of tries) t.then((list) => hits.push(...list), (e) => faults.push(e)).then(() => {
      if (!--open) return end();
      if (!timer && enough(hits)) timer = setTimeout(end, linger);
    });
  });
}

class Finder {
  constructor(shelves, { linger = LINGER_MS } = {}) {
    Object.assign(this, { shelves, linger });
  }

  /**
   * @param plan of ./words.js  @param o { how: 'look' asks the encyclopedia first, kind, page: 1 and on }
   * @returns { list, article, busy: every collection was out of reach }
   */
  async find(plan, { how = 'refs', kind = plan.kind, page = 1, signal } = {}) {
    const { shelves: s } = this, tries = [], from = (page - 1) * 30;
    let article = null;
    // "What does it look like" is a question about one thing, and an encyclopedia knows which.
    if (how === 'look' && page === 1) tries.push((async () => ((article = await s.article(plan.article, signal)), article ? s.pictures(article, signal) : []))());
    const photos = kind !== 'drawing', drawings = kind === 'drawing' || (!kind && how === 'refs');
    if (photos) {
      tries.push(s.commons(plan.photo[0], { kind: 'photo', fine: true, from }, signal), s.commons(plan.photo[0], { kind: 'photo', from }, signal), s.open(plan.photo[0], { kind: 'photo', page }, signal));
      for (const w of plan.photo.slice(1, plan.thought ? 3 : 2)) tries.push(s.commons(w, { kind: 'photo', n: 20, from }, signal));
    }
    if (drawings) {
      const few = !!photos;
      tries.push(s.open(plan.drawing[0].replace(/ illustration$/, ''), { kind: 'drawing', page, n: few ? 10 : 20 }, signal));
      for (const w of plan.drawing.slice(0, few ? 1 : 2)) tries.push(s.commons(w, { kind: 'drawing', n: few ? 15 : 30, from }, signal));
    }
    const ranked = (hits) => rank(hits, plan.mains || plan.main, { kind, asked: `${plan.title} ${plan.main}` });
    const { hits, faults } = await together(tries, (all) => ranked(all).length >= ENOUGH, signal, this.linger);
    let list = ranked(hits);
    // For a mood few hits have the very words; the collections have ordered them as well as they could.
    if (list.length < 5) list = [...list, ...rank(hits, plan.mains || plan.main, { kind, asked: plan.title, loose: true }).filter((x) => !list.some((y) => y.id === x.id) && x.score > 0)];
    // Without a wish for either: mostly the real thing, and some that somebody has drawn.
    if (!kind && how === 'refs') list = mix(list);
    return { list: lead(list), article, busy: !hits.length && faults.length === tries.length };
  }

  /** Those like one of the board. */
  async like(x, plan, { signal } = {}) {
    const words = tellers(plan.main).length ? plan.main : x.title, own = x.cats?.[0] || '';
    const tries = [this.shelves.like(x, signal), ...(own ? [this.shelves.commons(own, { kind: x.kind, n: 20 }, signal)] : []), ...(x.kind === 'drawing' ? plan.drawing.slice(0, 2) : plan.photo.slice(0, 2)).map((w) => this.shelves.commons(w, { kind: x.kind, n: 20, from: 20 }, signal))];
    const { hits, faults } = await together(tries, (all) => all.length >= 30, signal, this.linger);
    const near = new Set([...(x.cats || []), x.title].flatMap(wordsOf).map(stem).filter((w) => w.length > 3));
    const list = rank(hits.filter((h) => h.id !== x.id), words, { kind: x.kind, asked: `${plan.title} ${x.title}`, loose: true });
    const close = (h) => { const has = new Set(wordsOf(h.marks).map(stem)); let n = 0; for (const w of near) if (has.has(w)) n++; return n; };
    return { list: list.map((h) => ({ ...h, score: h.score + close(h) * 0.9 + (h.author === x.author ? 0.8 : 0) })).sort((a, b) => b.score - a.score), busy: !hits.length && faults.length === tries.length };
  }
}

/** Three of what is real to one that is drawn, as long as there are both. */
function mix(list) {
  const photos = list.filter((x) => x.kind === 'photo'), drawn = list.filter((x) => x.kind === 'drawing');
  if (photos.length < 5) return list;
  const out = [];
  while (photos.length || drawn.length) out.push(...photos.splice(0, 4), ...drawn.splice(0, 1));
  return out;
}

module.exports = { Finder, rank, lead, seemly, fit, together, mix };
