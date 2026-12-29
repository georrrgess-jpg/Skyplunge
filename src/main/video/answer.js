'use strict';
// Questions about a video. The place is looked for on the PC first; the model only gets the passages around it, or the
// whole of the captions where a question needs that. Nothing it says counts before it is checked here: the words that it
// says it goes by must stand in the captions, and a number in its answer has to be among them.
const { Index, whereSaid, numbersIn, tokens, stem, term } = require('./search');
const { timeOf } = require('./captions');
const { tame } = require('../outside');

const BACK = 5; // so many seconds before the place he starts to play
const NEAR = 10, SIDES = 1, MOST_CHARS = 14000; // passages that go to the model, and how many beside each
const WHOLE = 60000; // letters of captions, about an hour of talk: with less than that all of it is kept with the model from the second question on
const MOST_WHOLE = 420000; // more than five hours of talk

const ANSWER = [
  'You answer a question about a video from its captions, for somebody who is watching it.',
  'Each passage begins with its number and its time. Go only by them, never by what you know yourself.',
  'Return {"found":true,"answer":"one or two short sentences","at":number of the passage,"quote":"6 to 20 words copied from that passage exactly, that prove the answer","value":"the one number or name that was asked for, or empty","kind":"number" or "name" or "","others":[numbers of other passages that also answer it]}.',
  'If the passages do not answer it, return {"found":false,"near":"at most ten words on what the video says about the subject, or empty"}. Say so rather than guessing.',
  'Captions made by a machine have slips in names. Answer in the language of the question. Do not mention passages, captions or their numbers.',
].join('\n');
const POINTS = [
  'You list the main points of a video from its captions.',
  'Each passage begins with its number and its time.',
  'Return {"about":"one sentence on what the video is about","points":[{"at":number of the passage where it is said,"text":"the point in one short sentence, at most 18 words","quote":"6 to 16 words copied from that passage exactly"}]}. Give them in the order of the video, spread over all of it, without introductions, greetings, advertising or requests to subscribe.',
].join('\n');
const PLACE = [
  'You find a place in a video from its captions.',
  'Each passage begins with its number and its time. Return {"at":number of the passage where what is asked for begins,"quote":"5 to 14 words copied from that passage exactly"} or {"at":0} if it does not come up. A mere announcement ("later we will look at the settings") is not the place.',
].join('\n');

const line = (p) => `[${p.id}] ${timeOf(p.at)}${p.chapter ? ` (${tame(p.chapter)})` : ''} ${p.text}`;

/** What the video says, ready to be asked about. Lives as long as its tab. */
class Film {
  /** @param film { title, by, length, cues, passages, chapters, auto } */
  constructor(film) {
    Object.assign(this, film);
    this.index = new Index(this.passages);
    this.size = this.passages.reduce((n, p) => n + p.text.length + 12, 0);
    this.asked = 0; // questions that went to the model
    this.kept = false; // whether the model has all of it in its cache
  }

  /** The passages around what the words of a question found, in the order of the video. */
  around(hits, near = NEAR) {
    const ids = new Set();
    for (const h of hits.slice(0, near)) for (let i = h.p.id - SIDES; i <= h.p.id + SIDES; i++) if (this.passages[i - 1]) ids.add(i);
    let room = MOST_CHARS;
    const best = [...ids].sort((a, b) => rank(hits, a) - rank(hits, b)).filter((id) => (room -= this.passages[id - 1].text.length) > 0);
    return best.sort((a, b) => a - b).map((id) => this.passages[id - 1]);
  }

  whole() {
    return `Captions of the video “${tame(this.title || '')}”${this.chapters.length ? `. Chapters: ${this.chapters.map((c) => `${timeOf(c.at)} ${tame(c.title)}`).join('; ').slice(0, 4000)}` : ''}\n${this.passages.map(line).join('\n')}`.slice(0, MOST_WHOLE);
  }

  /**
   * What to send for a question: little when the words of it point somewhere, all of it when they don't.
   * @param anew after passages that had no answer in them
   */
  question(q, { anew = false } = {}) {
    const found = this.index.find(q, 12), sure = found.known >= 0.55 && found.hits.length > 0;
    // The second question about a short video is where keeping all of it begins to pay.
    const all = anew || this.kept || !sure || (this.asked > 0 && this.size <= WHOLE);
    const passages = all ? null : this.around(found.hits);
    return { all, found, ask: {
      instructions: ANSWER, max: 500,
      ...(all ? { kept: this.whole(), payload: { question: q, likely: found.hits.slice(0, 4).map((h) => h.p.id) } } :
        { payload: { video: this.title, question: q, passages: passages.map(line) } }),
    } };
  }

  points(n) { return { instructions: POINTS, kept: this.whole(), payload: { how_many: n }, max: 260 + n * 90 }; }

  place(what, hits, after) {
    const all = !hits.length || this.kept;
    return { instructions: PLACE, max: 160, ...(all ? { kept: this.whole() } : {}), payload: { looking_for: what, ...(after ? { after: timeOf(after) } : {}), ...(all ? {} : { passages: this.around(hits).map(line) }) } };
  }

  /** The second at which these words begin, looked for in the passage that was named and beside it, then everywhere. */
  second(id, quote) {
    const p = this.passages[id - 1];
    if (typeof quote !== 'string') return null;
    // The words are the proof. With the wrong number beside them they still stand where they stand.
    const hit = (p && whereSaid(this.cues, quote, { from: p.cues[0] - 3, to: p.cues[1] + 3 })) || whereSaid(this.cues, quote), passage = hit && (this.passages.find((x) => hit.cue >= x.cues[0] && hit.cue < x.cues[1]) || p);
    return passage ? { at: this.cues[hit.cue].at, cue: hit.cue, passage } : null;
  }

  /**
   * What came back, checked. @returns { found: true, text, at, said, value, kind, others: [seconds] }, { found: false, near },
   * or null when the proof does not stand in the video: then it counts for nothing.
   */
  checked(data, q = '') {
    if (!data || data.found !== true) return { found: false, near: words(data?.near, 90) };
    const text = words(data.answer, 420), place = this.second(Number(data.at), data.quote);
    if (!text || !place) return null;
    const near = this.cues.slice(Math.max(0, place.cue - 8), place.cue + 14).map((c) => c.text).join(' '), there = new Set(numbersIn(near)), mine = new Set(numbersIn(q));
    // A number that nobody says there is made up. One of the question may come back in the answer.
    if (numbersIn(text).some((n) => !there.has(n) && !mine.has(n) && !(n.length === 1 && Number(n) < 4))) return null;
    const value = words(data.value, 60), kind = ['number', 'name'].includes(data.kind) ? data.kind : '';
    const stands = value && (kind === 'number' ? numbersIn(value).some((n) => there.has(n)) : has(near, value));
    const others = [...new Set((Array.isArray(data.others) ? data.others : []).map(Number))].map((id) => this.passages[id - 1]).filter((p) => p && p !== place.passage).map((p) => p.at);
    return { found: true, text, at: place.at, said: this.words(place.cue), others: others.slice(0, 8), ...(stands ? { value, kind } : {}) };
  }

  /** What is said there, until there is a pause or enough of it. */
  words(i) {
    let out = this.cues[i].text;
    for (let k = i + 1; k < i + 4 && this.cues[k] && this.cues[k].at - this.cues[k - 1].to < 1.5 && out.length < 90 && !/[.?!]$/.test(out); k++) out += ` ${this.cues[k].text}`;
    return out;
  }

  checkedPoints(data, n) {
    const out = [];
    for (const p of Array.isArray(data?.points) ? data.points : []) {
      const place = this.second(Number(p?.at), p?.quote), text = words(p?.text, 200);
      if (place && text && !out.some((x) => x.text === text)) out.push({ at: place.at, text });
    }
    return { about: words(data?.about, 240), points: out.sort((a, b) => a.at - b.at).slice(0, n) };
  }

  /** Where else it comes up, without the model: the best hits that are not beside the ones he has shown. */
  elsewhere(q, shown) {
    const { hits } = this.index.find(q, 20), top = hits[0]?.score || 0;
    const out = [];
    for (const h of hits) {
      if (h.score < top * 0.35 || h.share < 0.34) continue;
      const at = this.exact(h.p, q);
      if ([...shown, ...out].every((s) => Math.abs(s - at) > 25)) out.push(at);
    }
    return out.slice(0, 8);
  }

  /** The cue in a passage where the words of a question come, rather than the start of the passage. */
  exact(p, q) {
    const { hits, words } = this.index.results(q);
    let offset = hits.find((h) => h.p === p)?.offset;
    for (const cue of this.cues.slice(...p.cues)) {
      if (offset >= 0) {
        offset -= tokens(cue.text).length;
        if (offset < 0) return cue.at;
      } else if (numbersIn(cue.text).some((n) => words.includes(n))) {
        // "Forty two" can match 42 in the passage without a literal token for it.
        return cue.at;
      }
    }
    return p.at;
  }

  /**
   * Where something is dealt with, by words alone when they are clear about it. "Later we'll get to the settings" is only
   * announced there, so places where it stays the subject count more.
   * @param after only from this second on  @returns { at, sure, hits }
   */
  topic(what, after = 0) {
    const stems = new Set(this.index.find(what, 1).words), chapter = this.chapters.find((c) => c.at >= after - 1 && [...stems].length && [...stems].every((w) => tokens(c.title).map(term).includes(w)));
    if (chapter) return { at: chapter.at, sure: true, hits: [], chapter: chapter.title };
    const hits = this.index.find(what, 20).hits.filter((h) => h.p.to > after && h.share >= 0.5);
    const scored = hits.map((h) => {
      const text = h.p.text.toLowerCase(), dense = tokens(text).map(term).filter((w) => stems.has(w)).length;
      const stays = [h.p.id, h.p.id + 1].map((id) => this.passages[id]).filter((n) => n && tokens(n.text).some((w) => stems.has(term(w)))).length;
      return { ...h, score: h.score + dense * 0.5 + stays * 0.8 - (LATER.test(text) ? 3.5 : 0) + (OPENS.test(text) ? 1.2 : 0) };
    }).sort((a, b) => b.score - a.score || a.p.at - b.p.at);
    if (!scored.length) return { at: null, sure: false, hits: [] };
    const [one, two] = scored;
    return { at: Math.max(after, this.exact(one.p, what)), sure: one.share >= 0.8 && (!two || one.score > two.score * 1.25 || Math.abs(two.p.id - one.p.id) <= 2), hits: scored };
  }

  /** Where the introduction ends: { at, how } or null when nothing says so. */
  intro() {
    const first = this.chapters[0];
    if (first && this.chapters[1] && first.at < 3 && (/\b(?:intro(?:duction)?|welcome|overview|start|teaser|preview|hello|einleitung)\b/i.test(first.title) || this.chapters[1].at < 90)) return { at: this.chapters[1].at, how: 'chapter' };
    const early = this.cues.filter((c) => c.at < Math.min(420, Math.max(120, (this.length || 1200) * 0.2)));
    let best = null;
    for (const [i, c] of early.entries()) {
      const text = `${c.text} ${early[i + 1]?.text || ''}`;
      if (c.at < 4 || !BEGINS.test(text) || HEDGED.test(text)) continue;
      if (BEGINS.test(c.text) || BEGINS.exec(text).index < c.text.length) best = c;
    }
    return best ? { at: best.at, how: 'words' } : null;
  }
}
const LATER = /\b(?:later(?: on)?|in a (?:moment|minute|bit|second|later)|next (?:video|time|week|lecture|lesson)|we(?:'ll| will) (?:come back|get) to|towards? the end|at the end of (?:this|the) (?:video|lecture)|going to (?:cover|look at|talk about) .{0,80}\b(?:and|then))\b/i;
const OPENS = /\b(?:let'?s (?:talk about|look at|move on|go (?:on )?to|open)|now (?:let'?s|we|i|to|for)|the (?:first|next|second|third|last) (?:thing|step|topic)|moving on|so what (?:is|are)|what about|turn to|on to)\b/i;
const BEGINS = /\b(?:let'?s (?:get (?:started|going|into it|right into)|begin|dive(?: right)? in|jump(?: right)? in|start(?: with| by|\b)|go ahead and (?:start|begin))|so,? (?:the )?first (?:thing|step|of all)|first of all,? (?:let'?s|we|you|open|i)|step (?:number )?one\b|without further ado|to (?:get started|begin(?: with)?),|(?:we(?:'ll| will)|i(?:'ll| will|'m going to)) (?:start|begin) (?:by|with|off)|okay,? so (?:first|to start))/i;
const HEDGED = /\b(?:before we (?:get started|begin|start|dive|jump)|if you(?:'re| are) (?:just )?getting started)\b/i;
const rank = (hits, id) => { const i = hits.findIndex((h) => Math.abs(h.p.id - id) <= SIDES); return i < 0 ? 99 : i * 2 + (hits[i].p.id === id ? 0 : 1); };
const words = (s, most) => (typeof s === 'string' ? tame(s).replace(/\s+/g, ' ').trim().slice(0, most) : '');
const has = (text, value) => { const t = tokens(text).map(stem), v = tokens(value).map(stem); return v.length > 0 && v.every((w) => t.includes(w)); };

const LOOK = 'You see one still of a video at the second where its speaker says something. Return {"shows":"same" if the picture shows the same number or name, "different" if it plainly shows another one for the very same thing, or "nothing" if it shows none or you are not sure,"text":"what stands in the picture, copied exactly, at most 40 letters, or empty"}.';
/**
 * Whether the picture agrees with what was said. First by the text recognition of the PC, then by the model.
 * @param written the words on the still, or null when they could not be read here
 * @returns 'same', or null when only the model can tell
 */
function agrees(value, kind, written) {
  if (!written) return null;
  if (kind === 'number') { const n = numbersIn(written); return numbersIn(value).every((x) => n.includes(x)) && numbersIn(value).length ? 'same' : null; }
  return has(written, value) ? 'same' : null;
}
const lookAsk = (value, said, image) => ({ instructions: LOOK, payload: { value, said }, images: [{ image }], max: 120 });
/** @returns what the picture shows instead, or '' */
function differs(data, value, kind) {
  const text = words(data?.text, 60);
  if (data?.shows !== 'different' || !text) return '';
  if (agrees(value, kind, text) === 'same') return ''; // it reads the same after all
  return kind === 'number' && !numbersIn(text).length ? '' : text;
}

module.exports = { Film, agrees, lookAsk, differs, BACK };
