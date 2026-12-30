'use strict';
// Finds the photos that fit what was asked. First what is certain: the time, the place, the people that have a name. Then
// every photo that is left is compared with the words. It all happens in memory, in a few thousandths of a second.
const { LONG } = require('./store');
const { somebody } = require('./people');
const { within } = require('./when');
const { fits, plain } = require('./places');
const { same, groups, better } = require('./same');
const { pair, together, person } = require('./pair');
const usualWords = require('./common');

const COMMON = 0.5; // how much of what fits everything is taken off
const DOUBT = 0.155; // the best one is below: nothing really shows it
const NOBODY = -0.4, SOMEBODY = 0.5; // on the scale of people.js
const LEFT_OUT = 0.13; // a photo that fits what is not wanted this well is left out

/** What a search says to the network. Two ways to say it are steadier than one. */
const ways = (text) => [text, /^(?:a|an|the|my|our|some|two|three|\d+)\b/i.test(text) ? `a photo of ${text}` : `a photo of a ${text}`];

class Finder {
  /** @param say (sentences) => a direction  @param common directions of the usual things (common.js), or null */
  constructor({ store, say }) {
    Object.assign(this, { store, say, shelf: null, usual: null });
  }

  /** Something on the shelf has changed. */
  stale() {
    this.shelf = null;
  }

  open() {
    if (!this.shelf) {
      const s = (this.shelf = this.store.shelf());
      s.rows.forEach((r, i) => (r.i = i));
      s.people = new Float32Array(s.rows.length);
      for (let i = 0; i < s.rows.length; i++) s.people[i] = somebody(s.vectors, i * LONG, s.sizes[i]) + (s.rows[i].faces > 0 ? 4 : 0);
      s.common = null;
    }
    return this.shelf;
  }

  cos(i, j, shelf = this.shelf) {
    const { vectors: v, sizes } = shelf;
    let sum = 0;
    for (let k = 0, a = i * LONG, b = j * LONG; k < LONG; k++) sum += v[a + k] * v[b + k];
    return sum * sizes[i] * sizes[j];
  }

  /** How well each photo fits a direction. */
  against(q, shelf = this.shelf) {
    const { vectors: v, sizes } = shelf, out = new Float32Array(sizes.length);
    for (let i = 0, at = 0; i < out.length; i++, at += LONG) {
      let sum = 0;
      for (let k = 0; k < LONG; k += 4) sum += q[k] * v[at + k] + q[k + 1] * v[at + k + 1] + q[k + 2] * v[at + k + 2] + q[k + 3] * v[at + k + 3];
      out[i] = sum * sizes[i];
    }
    return out;
  }

  /** What each photo has of everything: the middle of the ten usual things that it fits best. */
  ordinary(s = this.shelf) {
    if (s.common || !this.usual) return s.common;
    const best = Array.from({ length: s.rows.length }, () => new Float32Array(10).fill(-1));
    for (const u of this.usual) {
      this.against(u, s).forEach((x, i) => {
        const b = best[i];
        if (x <= b[0]) return;
        let k = 1;
        for (; k < 10 && b[k] < x; k++) b[k - 1] = b[k];
        b[k - 1] = x;
      });
    }
    return (s.common = Float32Array.from(best, (b) => (b.reduce((n, x) => n + x, 0) / 10) * COMMON));
  }

  async fit(text, shelf = this.shelf, known = null) {
    const s = this.against(known || await this.say(Array.isArray(text) ? text : ways(text)), shelf), off = this.ordinary(shelf);
    if (off) for (let i = 0; i < s.length; i++) s[i] -= off[i];
    return s;
  }

  async rankPair(parts, score, shelf) {
    // Reuse directions made with the same prompts when the model was unpacked.
    const subject = (text) => this.fit(text, shelf, this.usual?.[usualWords.indexOf(text.toLowerCase())]);
    // A generic person prompt has little to say about what someone is doing.
    // Keep the action, look for the object, and use the existing person detector
    // as a soft check so a distant or partially hidden person can still match.
    const objects = parts.filter((p) => !person(p));
    if (!objects.length) return score;
    if (objects.length === 1) {
      const object = await subject(objects[0]);
      return score.map((x, i) => (x + object[i]) / 2 - 0.03 * Math.max(0, Math.min(1, SOMEBODY - shelf.people[i])));
    }
    const [a, b] = parts;
    const both = await this.fit([`a scene with both ${b} and ${a}`, `both ${a} and ${b} are visible`], shelf);
    return together(score, both, await subject(a), await subject(b));
  }

  /**
   * @param q see ask.js, and `like`: the number of a photo, `among`: only these numbers, `who`: [[numbers of photos of each person]]
   * @returns { ids: the best first, all: how many there are, more: { id: [ids that are nearly the same] }, sign: what to say about it }
   *   sign: { place: 'none' | 'folder' | 'looks', time: 'none', doubt: true, unplaced: how many of them do not say where they are from }
   */
  async search(q, { most = 12, from = 0 } = {}) {
    // Indexing may invalidate this.shelf while the text network is running. Keep all
    // directions and duplicate comparisons on the same rows for this search.
    const shelf = this.open(), { rows, people, at } = shelf, sign = {}, own = q.like ? at.get(q.like) : undefined;
    let left = rows, words = q.text;
    const only = (test) => (left = left.filter(test));
    if (q.among) only(((set) => (r) => set.has(r.id))(new Set(q.among)));
    if (q.like && own === undefined) return { ids: [], all: 0, more: {}, sign: { gone: true } };
    if (own !== undefined) only((r) => r.i !== own);
    // Pictures of a screen are only in the way, unless they are asked for.
    if (q.kind === 'screenshot') only((r) => r.kind === 'screenshot');
    else if (!(own !== undefined && rows[own].kind)) only((r) => r.kind !== 'screenshot');
    for (const ids of q.who || []) only(((set) => (r) => set.has(r.id))(new Set(ids)));
    if (q.when) {
      const hit = left.filter((r) => within(r.taken, q.when));
      if (hit.length || !q.when.soft) left = hit;
      if (!hit.length) (sign.time = 'none'), q.when.soft && (words = [words, q.when.label].filter(Boolean).join(', '));
    }
    if (q.where) {
      const sure = left.filter((r) => r.country && fits(r, q.where)), name = plain(q.where.said || q.where.name), also = plain(q.where.name);
      // "Italy 2019" as the name of a folder says it as well as the camera does.
      const near = left.filter((r) => !sure.includes(r) && !r.country && ((f) => f.includes(` ${name} `) || f.includes(` ${also} `))(` ${plain(r.path)} `));
      if (near.length && !sure.length) sign.place = 'folder';
      const bare = plain(words) === name; // "photos of Paris" and nothing more
      if (sure.length || near.length) {
        if (!q.where.soft || bare) left = [...sure, ...near];
        if (bare) words = '';
        else if (q.where.soft) sign.there = new Set([...sure, ...near].map((r) => r.i));
      } else if (!q.where.soft) { // a soft one may as well be a thing: a turkey, a china cup
        // From there, but not then, or not of what else they want: that is no reason to show something else.
        sign.place = rows.some((r) => r.country && fits(r, q.where)) ? 'other' : 'none';
        sign.placed = left.filter((r) => r.country).length;
        sign.unplaced = left.length - sign.placed;
        words = [words, q.where.name].filter((w, i, l) => w && !l.slice(0, i).some((x) => plain(x).includes(plain(w)))).join(', ');
        if (sign.place === 'other') left = [];
        else only((r) => !r.country); // those that are from somewhere else for certain are none
      }
    }
    if (q.but?.when) only((r) => !within(r.taken, q.but.when));
    if (q.but?.where) only((r) => !(r.country && fits(r, q.but.where)));

    let score = null, caption = null;
    if (own !== undefined) score = this.likeness(own);
    if (words) {
      const s = await this.fit(words, shelf);
      caption = s;
      if (left.length) sign.top = Math.max(...left.slice(0, 1e5).map((r) => s[r.i]));
      score = score ? score.map((x, i) => x * 0.6 + s[i] * 2) : s;
    }
    // Without words, the finest ones stand in front: sharp, well lit, and of something.
    score ||= q.order && !q.not?.length ? new Float32Array(rows.length) : await this.fine(shelf);
    if (q.people === 'none') {
      score = score.slice();
      only((r) => people[r.i] < NOBODY);
      left.forEach((r) => (score[r.i] -= 0.012 * Math.max(0, people[r.i] + 3)));
    } else if (q.people === 'some') only((r) => people[r.i] > SOMEBODY);
    for (const word of q.not || []) {
      const s = await this.fit(word, shelf);
      score = score.slice();
      only((r) => s[r.i] < LEFT_OUT);
      left.forEach((r) => (score[r.i] -= 0.8 * Math.max(0, s[r.i] - LEFT_OUT / 2)));
    }
    if (sign.there) (score = score.slice()), sign.there.forEach((i) => (score[i] += 0.06)), delete sign.there;
    if (sign.top !== undefined && sign.top < DOUBT) sign.doubt = true;
    delete sign.top;
    // Confidence and how many dated matches to keep use the original scale. Never
    // mistake a place or time appended as a fallback for a second object.
    const parts = left.length > 1 && words && words === q.text && own === undefined && pair(words);
    let rank = score;
    if (parts) {
      const paired = await this.rankPair(parts, caption, shelf);
      // Apply the same people, exclusion and place adjustments to the new ranking.
      rank = score === caption ? paired : paired.map((x, i) => x + (score[i] - caption[i]));
    }
    const best = (a, b) => rank[b.i] - rank[a.i];
    if (q.order === 'new' || q.order === 'old') {
      if (words) left = left.sort(best).slice(0, Math.max(24, left.filter((r) => score[r.i] > DOUBT).length));
      left.sort((a, b) => (q.order === 'new' ? b.taken - a.taken : a.taken - b.taken));
    } else left = [...left].sort(best);
    return { ...this.wall(left, { most, from, spread: !words && own === undefined && !q.order, own: rows[own], finest: !q.order }, shelf), all: left.length, sign };
  }

  /** Those that are nearly the same share one place on the wall. */
  wall(list, { most, from, spread, own, finest = true }, shelf = this.shelf) {
    const ids = [], more = {}, shown = [], days = new Map(), later = [], twins = new Map();
    const join = (r) => {
      if (own && same(own, r, this.cos(own.i, r.i, shelf))) return true; // another shot of the very same is no news
      const twin = shown.find((s) => same(s, r, this.cos(s.i, r.i, shelf)));
      if (twin) (twins.get(twin) || twins.set(twin, []).get(twin)).push(r);
      return !!twin;
    };
    const day = (r) => Math.floor(r.taken / 864e5);
    let n = 0;
    for (const r of list) {
      if (shown.length >= from + most && n++ > 150) break; // the doubles of those that are shown stand close behind them
      if (join(r)) continue;
      if (shown.length >= from + most) continue;
      if (spread && (days.get(day(r)) || 0) >= 2) { later.push(r); continue; } // not twelve of one afternoon
      days.set(day(r), (days.get(day(r)) || 0) + 1);
      shown.push(r);
    }
    for (const r of later) if (shown.length < from + most && !join(r)) shown.push(r);
    for (const r of shown.slice(from)) {
      const [best, ...others] = [r, ...(twins.get(r) || [])].sort(finest ? better : () => 0); // the sharp large one hangs there, not its small copy
      ids.push(best.id);
      if (others.length) more[best.id] = others.map((o) => o.id);
    }
    return { ids, more };
  }

  likeness(i) {
    const s = this.shelf, q = Float32Array.from({ length: LONG }, (_, k) => s.vectors[i * LONG + k] * s.sizes[i]);
    return this.against(q);
  }

  /** How fine a photo is, as far as such a network can tell. */
  async fine(s = this.shelf) {
    if (s.fine) return s.fine;
    const good = this.against(await this.say(['a beautiful photo, well lit and sharp', 'a favorite vacation photo']), s), bad = this.against(await this.say(['a blurry, dark and boring photo', 'a photo of a receipt or a document']), s);
    return (s.fine = good.map((x, i) => x - bad[i] + 0.01 * Math.min(3, Math.log10(1 + (s.rows[i].sharp || 0)))));
  }

  /**
   * Photos that are nearly the same.
   * @param ids of these and of what is nearly the same as one of them; without it, of all
   * @returns [[id, …]] the best one of each group first
   */
  alike(ids = null) {
    const { rows, at } = this.open(), cos = (i, j) => this.cos(i, j), photos = rows.filter((r) => r.kind !== 'screenshot');
    let list = photos;
    if (ids) {
      const these = ids.map((id) => rows[at.get(id)]).filter(Boolean), set = new Set(these);
      if (these.length <= 60) for (const r of photos) if (!set.has(r) && these.some((t) => same(t, r, cos(t.i, r.i)))) set.add(r);
      list = [...set];
    }
    return groups(list, cos).map((g) => g.map((r) => r.id));
  }

  /** Whether somebody may be on it. In doubt yes. */
  someone(r) {
    const { people, at } = this.open(), i = at.get(r.id);
    return i === undefined || people[i] > NOBODY;
  }

  /** Rows for those numbers, those that are still there. */
  rowsOf(ids) {
    const { rows, at } = this.open();
    return ids.map((id) => rows[at.get(id)]).filter(Boolean);
  }
}

module.exports = { Finder, ways, DOUBT };
