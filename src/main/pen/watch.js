'use strict';
// Looks over the pen's shoulder: does the program show what was typed? Now and then, in the pauses, the
// words before the cursor are read and compared. A slow program is waited for. Letters that never arrived
// and words that the program has changed by itself are put right. When the cursor stands at another place,
// the pen takes its hands off. Where the text cannot be read, as in Google Docs, he goes by the window and
// the box that has the keyboard, and says so in the end.
const { Aborted } = require('../input');
const { bare, spaced, exact, fits, mending, missing, near, bitten, remains, differences, cutBack, graphemes } = require('./match');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LOOK_MS = 450, OFTEN_MS = 120; // between two looks, at the least
const LETTERS = 10; // after which he looks, also within a word
const BEHIND = 9; // steps that a program may lag before he waits for it
const TRAIL = 90; // how far back he knows what stood there
const FAR = 24; // steps since the last look after which he waits for the next one, however fast he types
const READS = 120, NEXT = 40; // letters that are read before the cursor, and behind it
const OVERDUE_MS = 2500; // the longest that he waits for an answer
const SPACE_MS = 120; // until the space has arrived that was typed last
const TAKES_MS = 1500; // so long a program may take to take a letter away
const STUCK_MS = 9000; // a program that shows nothing new for so long
const ASIDE_MS = 700; // so long letters may take to show up when nothing else is typed
const CHANGED_MS = 170; // another word in the place of one is no letter on its way
const OWN = 8; // letters of his behind the cursor that can be no chance
const UNSURE = 0; // it may be his place, and it may be a space further on: as null, but worth another look
const LONGEST = 24000; // letters that are compared in the end

class Watch {
  constructor(pen, now) {
    Object.assign(this, { pen, now, steps: 0, askedAt: 0, lag: 0, trouble: false, looking: null, lookedAt: 0, hung: 0, blind: 0, strange: 0, base: 0, mended: new Map(), copyAt: -1, copySaid: null });
    this.sees = pen.behind ? null : false; // nobody knows before some letters stand there
    this.trail = [{ n: 0, real: now.real }];
    this.good = now.real; // what he has seen to stand there last,
    this.shown = ''; // how the program shows that,
    this.beyond = null; // and what stood behind it
    this.start = ''; // what stood before the first letter
    this.slip = null; // { at, gone }: the letters of a slip that he has taken back since, behind `at`, whether the program has got to it or not
    this.text = null; // how the document read, once the program is seen to be slow: a key may be on its way for long there
    this.box = null;
    this.often = !!pen.agent?.inBrowser?.(); // a page or its address bar can take the cursor at any moment
    this.over = false;
  }
  end() {
    this.over = true;
  }

  // --- what should stand there ---------------------------------------------------------------------
  /** So it stands there now. @param look he looks at the next chance */
  stands(real, look = false) {
    const was = this.now.real;
    if (real.length < was.length && was.startsWith(real)) this.slip = { at: real, gone: was.slice(real.length) + (this.slip?.at === was ? this.slip.gone : '') };
    this.now.real = real;
    this.steps++;
    this.cut();
    this.trail.push({ n: this.steps, real });
    if (this.trail.length > TRAIL) this.trail.shift();
    if (look) this.lookedAt = 0;
    if (look || this.steps - this.askedAt >= (this.often ? 2 : LETTERS) || /[\s.,;:!?)]$/.test(real)) this.glance();
  }
  /** So much of it is left while a sentence is being taken back: it counts from here on, and is looked at only once he is done or held up. */
  back(real) {
    const was = this.now.real;
    if (real.length < was.length && was.startsWith(real)) this.slip = { at: real, gone: was.slice(real.length) + (this.slip?.at === was ? this.slip.gone : '') };
    this.now.real = real;
    this.cut();
  }
  /** Some of what he has seen there is taken back since. What stands behind his place is the same as before. */
  cut() {
    const { good, now: { real } } = this;
    if (real.startsWith(good)) return;
    let n = 0;
    while (n < real.length && real[n] === good[n]) n++;
    const gone = good.slice(n).trimEnd(), shown = this.shown.trimEnd(), known = shown.endsWith(gone);
    this.good = good.slice(0, n);
    this.shown = known ? shown.slice(0, shown.length - gone.length) : '';
  }
  /** Nobody knows how it looks now, as after a table. */
  lost() {
    this.now.real = '';
    this.base = this.now.solid.length;
    this.trail = [{ n: ++this.steps, real: '' }];
    this.lag = 0;
    this.good = this.shown = '';
    this.slip = null;
    this.beyond = null;
    this.start = '';
    this.first = null;
  }
  /** What stands around the cursor before the first letter. */
  begins(at) {
    this.start = this.shown = typeof at.text === 'string' ? at.text : '';
    this.first = typeof at.text === 'string' ? at.text : null;
    this.beyond = typeof at.after === 'string' ? at.after : null;
  }
  /** All is well: this is his place, up to `real`. */
  seen(real, at) {
    if (real === this.now.real) this.slip = null;
    Object.assign(this, { sees: true, good: real, shown: at.text, beyond: at.after ?? null });
    this.cut(); // it may still have shown a slip that he has taken back
  }
  /** The words by which his place is known: those of this line, or some more when it has only just begun. @param shown as the program shows them, with quotes of its own */
  words(shown = false) {
    const known = shown && this.home() && this.now.real.startsWith(this.good), real = known ? this.home() + this.lately() : this.now.real, line = real.slice(real.lastIndexOf('\n') + 1), words = (line.trim().length > 5 ? line : real).slice(-40);
    return words.trim().length < 3 ? '' : words;
  }

  /** The same with what stood before the first letter, for when he has only just begun. */
  around() {
    return bare(this.now.real).length < 12 && this.now.real.startsWith(this.good) ? (this.home() + this.gap() + this.lately()).slice(-60).trimStart() : '';
  }

  /** More of what was typed, for when these words stand in the text a second time: their whole line, and the line before it as well. */
  wider() {
    const { real } = this.now, end = real.trimEnd().length, line = real.lastIndexOf('\n', end - 1) + 1, above = real.slice(0, line).trimEnd().length;
    const from = above ? [line, real.lastIndexOf('\n', above - 1) + 1] : [line];
    return [...new Set(from.map((i) => real.slice(Math.max(i, real.length - 600))))].filter((t) => t.trim().length > 40);
  }

  /**
   * Whether the cursor stands behind what was typed when it was as in `real`; null when that is too little to tell. Spaces do not
   * count there, as programs make their own of them, and the last words alone may stand in two places. So where something else
   * follows the cursor than before, that has to have a reason other than that it has moved by a few letters.
   * @param nearly before a space that he has typed is near enough, see spaces(), and so is one with some of a slip left behind it, see leftover()
   */
  at(at, real, nearly = false) {
    const is = fits(at.text, real), { beyond, now } = this;
    // His very first letters may well come again further on, and then the program has not gone back to them.
    if (is && this.start && real !== now.real && bare(real).length < 12 && !bare(at.text).endsWith(bare(this.start.slice(-24) + real))) return false;
    if (!is || this.same(at) !== false) return is;
    // So few letters may stand anywhere: they never prove that it is his place, but what is behind them can still prove that it is not.
    const open = bare(real).length < 12 ? null : true;
    const { after } = at, same = (gap) => after === (gap + beyond).slice(0, NEXT), spaces = (t, where) => where.exec(t)[0].length, HEAD = /^[^\S\n]*/, TAIL = /[^\S\n]*$/;
    const less = spaces(real, /\s*$/) - spaces(at.text, /\s*$/);
    if (less > 0 && real === now.real && same(real.slice(-less))) return nearly;
    const next = now.real.startsWith(real) ? /^\s*/.exec(now.real.slice(real.length))[0] : '';
    for (let n = 1; n <= next.length; n++) if (same(next.slice(0, n))) return false;
    // The line break that he has made is behind it, and what came next stands in front of that.
    const lately = exact(real.slice(this.good.length)).trimEnd(), one = lately.replace(/\n+/g, '');
    if (one && one !== lately && real.startsWith(this.good) && ['\n', '\n\n'].some(same) && exact(at.text).endsWith(one) && !exact(at.text).endsWith(lately)) return false;
    // His own letters are behind it, those that had arrived before it moved. A space may have gone astray in front of them.
    const words = at.text.trimEnd().slice(-Math.min(16, real.trimEnd().length)), left = after.trimStart(), whole = after.length < NEXT;
    const all = nearly ? [now.real] : this.typed();
    for (const typed of all) for (let i = typed.indexOf(words); i >= 0; i = typed.indexOf(words, i + 1)) {
      const on = typed.slice(i + words.length).trimStart();
      for (let n = 1; n <= on.length && n <= left.length && on[n - 1] === left[n - 1]; n++) {
        const line = on.slice(0, n) + beyond;
        if (whole ? line === left : line.startsWith(left)) return false;
      }
    }
    if (this.amid(after, !nearly && this.slip ? 1 : OWN, all) || this.astride(at, real)) return false;
    // Or a space of his, or one of theirs is among his words.
    const more = spaces(after, HEAD) - spaces(beyond, HEAD), n = -more, rest = beyond.slice(n);
    const past = more > 0 ? same(after.slice(0, more)) : n > 0 && after.startsWith(rest) && (beyond.length >= NEXT || after === rest);
    // Something else altogether follows: then all since he last saw his place has to stand here, and not only the end of it, which he may have typed after a jump.
    if (!past) return this.joined(at) ? open : false;
    // One of theirs is gone, and a slip that he has taken back stands there still: the key for it went elsewhere and took that instead.
    if (n > 0 && this.slip && real.length > this.slip.at.length && real.startsWith(this.slip.at)) return false;
    // Check the whole unverified stretch first. A later matching space can
    // otherwise hide an earlier jump when a slow editor delivers a batch.
    if (!exact(at.text).endsWith(exact(real).slice(-Math.max(24, real.length - this.good.length + 12)))) return false;
    // One of theirs in front of the cursor looks just like one of his that is still on its way.
    return n > 0 && spaces(real, TAIL) >= n ? UNSURE : open;
  }

  /** Whether what he has typed since he last saw his place stands right behind what stood there, as far as it can be read. */
  joined(at) {
    const all = bare(this.home().slice(-24) + this.gap() + this.lately()), seen = bare(at.text);
    // Where the text begins no further back, all of it can be read, and has to be there.
    return !!seen && seen.endsWith(at.text.length < READS ? all : all.slice(-seen.length));
  }
  /** All that he has typed lately, and also as it was before he took a slip back, as the program may not have come to that yet. */
  typed() {
    const { trail, now } = this, all = new Set([now.real]);
    for (let i = 1; i < trail.length; i++) if (trail[i].real.length < trail[i - 1].real.length) all.add(trail[i - 1].real);
    return all;
  }
  /** Whether what stands behind the cursor is his own, up to where the text of theirs goes on: it has gone back into it. @param least so many letters of his */
  amid(after, least, all = this.typed()) {
    const there = exact(after), next = exact(this.beyond), whole = after.length < NEXT;
    for (const typed of all) {
      const own = exact(typed.slice(-LONGEST)), line = own + next;
      for (let i = line.indexOf(there); i >= 0 && bare(own.slice(i, i + there.length)).length >= least; i = line.indexOf(there, i + 1)) if (!whole || i + there.length === line.length) return true;
      // Or he has typed on there, and these are the ones that he had come to before.
      for (let n = there.length; n > 0 && bare(there.slice(0, n)).length >= least; n--) if ((whole ? there.slice(n) === next : next.startsWith(there.slice(n))) && own.includes(there.slice(0, n))) return true;
    }
    return false;
  }

  /**
   * Whether the cursor has gone back over some of his letters and he has typed on there. Where a word and the next one begin alike,
   * what stands before the cursor reads just as it should ("and t", with "they " behind it): only what is behind it tells.
   */
  astride(at, real) {
    const { beyond, now } = this, text = exact(at.text), after = exact(at.after), next = exact(beyond), whole = at.after.length < NEXT;
    const lengths = [];
    for (let n = 1; n <= after.length; n++) if (after.slice(0, n).trim() && (whole ? after.slice(n) === next : next.startsWith(after.slice(n)))) lengths.push(n);
    if (!lengths.length) return false;
    const cut = Math.max(0, now.real.length - 300), typed = exact(now.real.slice(cut)), from = Math.max(exact(real.slice(cut)).length, typed.length - 40);
    for (let end = typed.length; end >= from; end--) {
      for (let on = 1; on <= 40 && text.endsWith(typed.slice(end - on, end)); on++) {
        const left = typed.slice(0, end - on), n = lengths.find((i) => left.endsWith(after.slice(0, i)));
        if (n && text.slice(0, -on).endsWith(left.slice(0, -n).slice(-8))) return true;
      }
    }
    return false;
  }

    // --- looking ----------------------------------------------------------------------------------------
  async look(letters = READS) {
    const r = this.pen.behind ? await Promise.resolve(this.pen.behind(letters, { after: NEXT })).catch(() => null) : null;
    return typeof r?.text === 'string' ? r : null;
  }
  /** The same with all that he has typed since he last saw his place, as several lines may go in at once. */
  far() {
    return this.look(Math.max(READS, Math.min(LONGEST, this.since().length + 60)));
  }
  async read(letters) {
    return (await this.look(letters))?.text ?? null;
  }
  /** Whether that is the same place, as the same stands behind it; null when nobody can tell. */
  same(at) {
    return typeof at?.after === 'string' && typeof this.beyond === 'string' ? at.after === this.beyond : null;
  }

  /** One look, beside the typing. */
  glance(force = false) {
    if (this.looking) return this.looking;
    if (!force && Date.now() - this.lookedAt < (this.often ? OFTEN_MS : LOOK_MS)) return null;
    if (this.sees === false && !this.pen.field) return null;
    this.lookedAt = Date.now();
    this.askedAt = this.steps;
    const asked = this.steps;
    if (this.pen.input.raw?.responsive?.(this.now.window) === false) this.hung = Date.now();
    this.looking = (this.sees === false ? this.atBox() : this.atText(asked)).catch(() => {}).finally(() => (this.looking = null));
    return this.looking;
  }

  async atText(asked) {
    const at = await this.far(), seen = at ? at.text : null;
    if (this.over) return;
    const enough = bare(this.now.real).length >= 4;
    if (seen === null || (!seen.trim() && enough && this.sees !== true)) {
      if (seen === null && this.pen.field) await this.atBox();
      if (!enough) return;
      // A program that could be read a moment ago has something selected, or the keyboard is somewhere else.
      if (++this.blind >= (!this.sees ? 4 : this.often ? 1 : 2)) this.sees ? (this.trouble = true) : (this.sees = false);
      return;
    }
    this.blind = 0;
    // The newest state that it shows. What was typed since the question does not count as lag.
    let known = false;
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const t = this.trail[i], is = this.at(at, t.real);
      if (is === UNSURE) return void (this.trouble = true);
      if (is === null) continue;
      known = true;
      if (!is) continue;
      this.seen(t.real, at);
      this.lag = Math.max(0, asked - t.n);
      if (this.lag) this.slow();
      const { now } = this;
      now.brake = this.lag > 4 ? Math.min(4, now.brake * 1.25) : Math.max(1, now.brake * 0.96);
      return;
    }
    if (known) this.trouble = true;
  }

  /** A slip is to be taken back, the program is behind with the keys, or the cursor jumps in it, so a backspace may be on its way when it jumps. What that would take is only known from how it reads now. Once for each text. */
  slow() {
    if (this.text || !this.pen.whole || !this.sees) return;
    this.text = Promise.resolve(this.pen.whole(this.now.window)).catch(() => null);
  }

  /** Which box has the keyboard, for programs whose text cannot be read. */
  async atBox() {
    const box = await Promise.resolve(this.pen.field()).catch(() => null);
    if (this.over || !box) return;
    this.box ??= box;
    if (box === this.box) this.strange = 0;
    else if (++this.strange >= 2) Object.assign(this.now, { touched: 'moved', pressed: Date.now() });
  }

  /** @returns whether he had to wait, so that all else is looked at once more */
  async held(signal) {
    if (this.hung) {
      if (this.pen.input.raw.responsive(this.now.window) !== false) this.hung = 0;
      else await sleep(150);
      return true;
    }
    if (this.trouble) {
      await this.settle(signal);
      return true;
    }
    // The answer is overdue: not much more goes out before it is there. And however fast he is, he does not get far without a look.
    const far = this.steps - this.askedAt;
    if (!this.looking && far >= (this.often ? 3 : FAR) && this.sees !== false) this.glance(true);
    if (this.looking && far > (this.often ? 2 : LETTERS + 2) && Date.now() - this.lookedAt < OVERDUE_MS) {
      await sleep(15);
      return true;
    }
    if (this.lag > BEHIND) {
      await this.catches(signal, 2);
      return true;
    }
    return false;
  }
  /** Waits until the program has shown what it was given. */
  async catches(signal, most) {
    const from = Date.now();
    for (let was = this.lag, since = from; this.lag > most && !this.trouble; ) {
      if (signal?.aborted) throw new Aborted();
      if (this.now.touched || this.now.waits) return;
      await sleep(70);
      await this.glance(true);
      if (this.lag < was) [was, since] = [this.lag, Date.now()];
      if (Date.now() - since > STUCK_MS) return void ([this.trouble, this.lag] = [true, 0]);
    }
  }
  /** While whole pieces go in at once. */
  async keepsUp(signal) {
    if (this.sees === false || this.steps - (this.keptAt || 0) < 5) return;
    this.keptAt = this.steps;
    await this.glance(true);
    await this.catches(signal, 2);
  }

  /**
   * Whether the cursor stands right behind what was typed, or null when nobody can tell.
   * @param copy also by copying the words before it, where that is the only way
   */
  async here({ copy = false } = {}) {
    const words = this.words(), { now, pen } = this;
    if (!words) return null;
    if (this.sees !== false) {
      const at = await this.far(), seen = at ? at.text : null;
      if (seen !== null && (seen.trim() || this.sees)) {
        const is = this.at(at, now.real, true), back = this.slip?.at === now.real ? this.slip.gone : '';
        if (is) {
          const { beyond } = this;
          this.seen(now.real, at);
          await this.spaces(at, beyond);
          if (back) await this.leftover(back, beyond);
        }
        // They have changed something further up in the line, and that is fine.
        const near = bare(now.real).slice(-16);
        if (is === false && near.length === 16 && bare(seen).endsWith(near)) {
          const clean = !!back && (await this.leftover(back, this.beyond));
          // But where something else follows as well and it was not them, the cursor has moved, and the last of his words stand there by themselves.
          if (clean || this.same(at) !== false || (now.touched === 'user' && !this.amid(at.after, 1))) return this.takes(seen, clean ? this.beyond : at.after), true;
        }
        return is === UNSURE ? null : is;
      }
      // Something is selected, and the next letter would take its place.
      if (this.sees) return false;
    }
    const said = pen.before ? await Promise.resolve(pen.before(words)).catch(() => null) : null;
    if (typeof said === 'boolean' || !copy || !pen.copied) return said ?? null;
    if (this.copyAt === now.pressed) return this.copySaid; // nobody has touched it since
    const text = await Promise.resolve(pen.copied()).catch(() => null);
    this.copyAt = now.pressed;
    return (this.copySaid = text?.trim() ? fits(text, now.real) : null);
  }
  /** Whether this is his place although the last letters are not all there: they had not arrived when they stepped in, or went elsewhere. They are typed again then. */
  async almost() {
    const at = this.since() ? await this.look() : null, seen = at?.text, is = this.same(at), home = this.home().slice(-60);
    if (is) {
      const i = home ? seen.lastIndexOf(home) : -1, gone = i < 0 ? null : missing(this.lately(), seen.slice(i + home.length) + at.after, this.beyond, this.beyond.length < NEXT);
      if (gone !== null) return this.without(gone, true), true;
    }
    if (is === false) return (this.trouble = !!(await this.elsewhere(at))); // settle() fetches them back
    const fix = seen && this.righted(seen), less = fix ? bare(fix.put).length - bare(fix.was).length : 0;
    if (less > 0 && less <= 3) this.trouble = true;
    return less > 0 && less <= 3;
  }
  /** What there is to read once a key has done something. */
  async next(before) {
    for (const end = Date.now() + 260; ; ) {
      await sleep(25);
      const seen = await this.read();
      if (seen !== before || Date.now() > end) return seen;
    }
  }
  /** The cursor may stand before the space that he has typed last: he goes behind it, or types it once more. */
  async spaces(at, beyond) {
    const { now, pen } = this, ends = (t) => /\s*$/.exec(t)[0].length, free = () => !now.touched || now.yields;
    let seen = at.text.slice(-READS), missing = ends(now.real) - ends(seen);
    if (missing <= 0 || ends(seen) === seen.length) return;
    if (typeof at.after === 'string' && typeof beyond === 'string') {
      // What stood behind it tells whether a space there is his or theirs. One of his may still be on its way.
      await sleep(SPACE_MS);
      at = await this.look();
      if (!at || !free() || at.text !== seen) return;
      const gap = now.real.slice(-missing), his = at.after === (gap + beyond).slice(0, NEXT);
      if (his || (at.after === beyond && !gap.includes('\n'))) {
        if (his) for (let i = 0; i < missing && free(); i++) await pen.input.combo(['right']);
        else await pen.input.type(gap);
        this.beyond = beyond;
        return;
      }
    }
    for (let i = 0; i < missing && free(); i++) {
      await pen.input.combo(['right']);
      const next = await this.next(seen);
      if (next === null || ends(next) > ends(seen)) {
        if (next !== null) seen = next;
        continue;
      }
      if (next !== seen) await pen.input.combo(['left']); // that was a letter of theirs
      if (!now.real.slice(-missing).includes('\n')) await pen.input.type(' '.repeat(missing - i));
      return;
    }
  }
  /** They stepped in while he took a slip back, and the last of the keys for it went to their place. So the slip still stands behind his. @returns whether some of it stood there and is gone */
  async leftover(back, beyond) {
    const { now, pen } = this, free = () => !now.touched || now.yields, at = typeof beyond === 'string' ? await this.look() : null;
    if (typeof at?.after !== 'string' || at.after === beyond) return false;
    // Such a key may have taken a letter further on, so not all of the rest has to be as it was.
    const m = beyond.length < NEXT ? NEXT : 24, is = (after, more = '') => typeof after === 'string' && exact(after).slice(0, m) === exact(more + beyond).slice(0, m);
    const letters = graphemes(back), left = letters.map((_, i) => letters.slice(0, i + 1).join('')).find((l) => is(at.after, l));
    if (!left) return false;
    const n = graphemes(left).length, until = async (so) => {
      for (const end = Date.now() + TAKES_MS; free() && Date.now() < end; await sleep(20)) {
        const l = await this.look();
        if (is(l?.after) && so(exact(l.text))) return free() && (this.beyond = l.after, true);
      }
      return false;
    };
    for (let i = 0; i < n && free(); i++) await pen.input.combo(['right']);
    for (let i = n; i > 0; i--) {
      const own = exact(at.text + letters.slice(0, i).join('')).slice(-60);
      if (!(await until((text) => text.endsWith(own)))) return false;
      await pen.input.combo(['backspace']);
    }
    return until((text) => exact(at.text).endsWith(text.slice(-60)));
  }
  /** What makes it read as he has typed it, see mending(). Of his first words what stood before them belongs to it, or the very first one could not be told from another place. */
  righted(seen) {
    const { now: { real }, first } = this, early = typeof first === 'string' && bare(real).length < 20;
    const fix = mending(seen, (early ? first : '') + real, undefined, early && first.length < 120);
    return fix && fix.put.length <= real.length ? fix : null;
  }
  /** From now on it counts as it stands there. */
  takes(seen, after = this.beyond) {
    this.slip = null;
    this.start = '';
    this.first = null;
    this.now.real = seen.replace(/\r\n?/g, '\n');
    this.trail = [{ n: ++this.steps, real: this.now.real }];
    this.good = this.now.real;
    [this.shown, this.beyond] = [seen, after ?? null];
  }

  // --- something is not as it was typed ------------------------------------------------------------------
  async settle(signal) {
    const { now, pen } = this, began = Date.now(), away = () => signal?.aborted || now.touched || now.waits || String(pen.input.foreground()) !== String(now.window);
    this.trouble = false;
    await this.looking;
    let at = null, seen = null, was, since = Date.now();
    for (;;) {
      await sleep(90);
      if (signal?.aborted) throw new Aborted();
      if (away()) return void (now.fresh = true);
      at = await this.far();
      seen = at ? at.text : null;
      const is = seen === null ? false : this.at(at, now.real);
      if (is !== false && (is !== UNSURE || Date.now() - since > ASIDE_MS)) {
        this.lag = 0;
        if (is !== null || this.same(at) !== false) this.seen(now.real, at); // else nobody knows, and what stood behind his place is not to be forgotten for it
        return;
      }
      if (seen !== was) [was, since] = [seen, Date.now()];
      const fix = seen === null ? null : this.righted(seen), other = fix && bare(fix.was).length > bare(this.since()).length;
      if (Date.now() - since > (other ? CHANGED_MS : ASIDE_MS) || Date.now() - began > STUCK_MS) break;
    }
    const moved = () => Object.assign(now, { touched: 'moved', pressed: Date.now() });
    // The address bar of a browser comes first: with Escape it has its address back, which it would not have with backspaces.
    const inBar = (await Promise.resolve(pen.bar?.(this.lately(), signal)).catch(() => 0)) || 0;
    if (inBar) return this.without(graphemes(this.lately()).slice(-Math.abs(inBar)).join(''), inBar < 0), void moved();
    if (seen === null) return void moved();
    if (!seen.trim() && now.real.endsWith('\n')) this.sent();
    const lately = bare(this.since()), fix = this.righted(seen), there = fix && bare(fix.was), less = fix && bare(fix.put).length - there.length;
    const here = this.same(at), right = fix && fix.cut <= 90;
    // His place, and what stands there is not what he has typed.
    if (right && here) return this.put(fix, at, signal);
    // The cursor is somewhere else: what he has typed there goes again, and he goes back.
    const bite = here ? null : await this.bite(at), gone = here ? null : bite ? bite.gone : await this.elsewhere(at);
    if (gone !== null) {
      const left = !!gone && !(await this.takesOut(gone, at, signal));
      this.without(gone, left);
      if (bite) await this.heals(bite, left, at, signal);
      else if (!left) this.slow(); // it may jump again
      if (away()) return void (now.fresh = true);
      return (await pen.returned(signal)) ? undefined : void moved();
    }
    // Nobody can tell what stood behind it. Another word than the one he has typed is there, or a letter or two did not arrive.
    if (right && here === null && (!lately.endsWith(there) || less <= 2)) return this.put(fix, at, signal);
    if (await pen.returned(signal)) return;
    // Or more of it was lost, when nothing of it is to be found.
    const left = await this.look(), lost = left && !now.touched && mending(left.text, now.real);
    // What seems to be missing stands behind the cursor: it is not lost, he is only in the midst of it.
    if (lost && typeof left.after === 'string' && typeof this.beyond === 'string' && this.amid(left.after, OWN)) return void moved();
    if (lost && bare(lost.put) && !bare(lost.was) && !(await this.stood(lost.put))) return this.put(lost, left, signal);
    // How many of the last letters went there is not known, and taking one too many would cost them one of their own.
    now.astray = this.since();
    moved();
  }
  /** Whether these words stand somewhere in the text, as far as that can be told. */
  async stood(words) {
    const { now, pen } = this, all = await Promise.resolve(pen.whole?.(now.window)).catch(() => null);
    return !all || bare(all).includes(bare(words));
  }
  /** The letters since he last saw that all was well. */
  since() {
    const { real } = this.now;
    return real.startsWith(this.good) ? real.slice(this.good.length) : '';
  }

  /** One key, for which the hands and the window are looked at as before every other. @returns whether it was pressed */
  async step(signal, work) {
    const { now, pen } = this;
    if (signal?.aborted) throw new Aborted();
    if (now.touched || (!pen.input.share?.active && pen.input.raw?.anyKeyDown?.()) || String(pen.input.foreground()) !== String(now.window)) return false;
    await work();
    await sleep(24);
    return true;
  }
  /** The words at his place as the program shows them, up to where he saw it last, and all that he has typed since, with the spaces between the two. */
  home() {
    return (this.shown || this.good).trimEnd().slice(-READS);
  }
  lately() {
    const { good } = this;
    return good.slice(good.trimEnd().length) + this.since();
  }
  /** What stands between the two when he has seen nothing of his own yet, such as a line break of theirs. */
  gap() {
    return this.good ? '' : this.shown.slice(this.shown.trimEnd().length);
  }
  /** The letters that are not at his place although he has typed them, for the cursor is somewhere else; null when nobody can tell. */
  async elsewhere(at) {
    const { pen, beyond } = this, home = this.home(), gap = this.gap(), mine = this.lately(), line = home.slice(home.lastIndexOf('\n') + 1);
    if (beyond === null || !this.now.real.startsWith(this.good)) return null;
    const close = near(at.text, at.after || '', home + gap, mine, beyond, NEXT);
    if (close !== null) return close;
    // The shorter ones as well: what went astray may stand in the middle of the longer ones.
    for (const n of pen.beside ? [60, 30, 18] : []) {
      const words = (bare(line).length >= 12 ? line : home).slice(-n).trimStart();
      const has = bare(words).length >= 12 ? await Promise.resolve(pen.beside(words, gap.length + mine.length + NEXT + 8)).catch(() => null) : null;
      if (typeof has === 'string') return exact(has).startsWith(exact(gap)) ? missing(mine, has.slice(gap.length), beyond, beyond.length < NEXT) : null;
    }
    // Another box, with nothing in it but what he has just typed.
    const all = exact(at.text), letters = graphemes(mine);
    if (at.after !== '' || all.length < 2 || at.text.length >= READS) return null;
    for (let n = letters.length; n > 0; n--) if (exact(letters.slice(-n).join('')) === all) return letters.slice(-n).join('');
    return null;
  }
  /**
   * Whether the last backspace for a slip was still on its way when the cursor jumped, and took a letter there. Then the slip still
   * stands at his place, and all that he has typed after it went where the cursor is now.
   * @returns { gone: those letters, lost: what the key has taken, or null when that cannot be told, where: the words before it }, or null when it was not so
   */
  async bite(at) {
    const { now, slip, beyond, pen } = this;
    if (!slip || typeof beyond !== 'string' || typeof at?.after !== 'string' || !slip.at.startsWith(this.good) || !now.real.startsWith(slip.at)) return null;
    const gone = now.real.slice(slip.at.length), text = exact(at.text), home = this.home(), mine = this.gap() + this.good.slice(this.good.trimEnd().length) + slip.at.slice(this.good.length), rest = graphemes(slip.gone);
    if (!text.endsWith(exact(gone))) return null;
    const before = text.slice(0, text.length - exact(gone).length), whole = beyond.length < NEXT;
    const line = home.slice(home.lastIndexOf('\n') + 1), local = (n) => {
      const end = rest.slice(0, n).join('') + beyond;
      return bitten(before, at.after, home + mine + end, n) || bitten(before, at.after, this.start + slip.at + end, n);
    };
    // What stands at his place settles it.
    for (const n of pen.beside ? [60, 30, 18] : []) {
      const words = (bare(line).length >= 12 ? line : home).slice(-n).trimStart();
      const has = bare(words).length >= 12 ? await Promise.resolve(pen.beside(words, mine.length + slip.gone.length + NEXT + 8)).catch(() => null) : null;
      if (typeof has !== 'string') continue;
      const k = rest.findIndex((_, i) => missing(mine + rest.slice(0, i + 1).join(''), has, beyond, whole) === '') + 1, was = k && (await Promise.resolve(this.text).catch(() => null));
      // The letter that it took may stand so near to his place that what stood behind that no longer reads the same either.
      const close = k ? null : this.nearby(rest, home, mine, has, before, at.after);
      if (close) return { gone, lost: close, where: before.slice(-24) };
      if (k) return { gone, lost: local(k) || (was ? bitten(before, at.after, was, k) : null), where: before.slice(-24) };
      break;
    }
    // The key took a letter among his own last words: it has to be the only way in which it can have come to this.
    if ((await this.elsewhere(at)) !== null) return null;
    for (let n = 1; n <= rest.length; n++) {
      const lost = local(n);
      if (lost) return { gone, lost, where: before.slice(-24) };
    }
    return null;
  }
  /** @param has what stands behind `home` now  @returns what is missing in it just where the cursor stands, with as many letters of the slip left as are missing there, or null */
  nearby(rest, home, mine, has, before, after) {
    const there = exact(has), behind = exact(after), head = exact(home);
    for (let n = 1; n <= rest.length; n++) {
      const own = exact(mine + rest.slice(0, n).join('')), all = own + exact(this.beyond);
      for (let i = own.length; i < all.length && there.slice(0, i) === all.slice(0, i); i++) {
        const lost = graphemes(all.slice(i)).slice(0, n).join(''), then = all.slice(i + lost.length);
        if (then && !there.startsWith(all) && there.slice(i, i + then.length) === then && behind.startsWith(then) && before.endsWith((head + all.slice(0, i)).slice(-24))) return lost;
      }
    }
    return null;
  }
  /** Gives back what such a key has taken from them. @param left whether letters of his still stand there */
  async heals({ gone, lost, where }, left, at, signal) {
    const { now, pen } = this;
    if (!left && lost && !lost.includes('\n')) {
      const seen = await this.look(), stood = exact(at.text).slice(0, exact(at.text).length - exact(gone).length).slice(-24);
      if (seen?.after === at.after && exact(seen.text).endsWith(stood) && (await this.step(signal, () => pen.input.type(lost)))) {
        // Not before it is there may anything be selected, or it would land in that.
        for (const end = Date.now() + TAKES_MS; Date.now() < end; await sleep(20)) if (exact((await this.look())?.text).endsWith((stood + lost).slice(-24))) return;
      }
    }
    now.bitten = where.trim().split(/\s+/).slice(-3).join(' ');
  }
  /** These letters do not stand at his place and are still to come. @param astray they may stand somewhere else */
  without(gone, astray) {
    const { now, pen } = this;
    if (!gone) return;
    if (astray) now.astray = gone;
    const { slip } = this;
    this.stands(now.real.slice(0, now.real.length - gone.length));
    this.slip = slip; // these were no slip, and the one before them may still stand there
    pen.rewind(gone);
  }
  /** Takes away what went to a wrong place, when exactly that stands there. @returns whether nothing of it is left */
  async takesOut(gone, at, signal) {
    const there = graphemes(at.text), want = exact(gone);
    let n = 0;
    while (n < there.length && exact(there.slice(there.length - n).join('')).length < want.length) n++;
    const more = there.slice(there.length - n).join('');
    return exact(more) === want && !(await this.clears(at.text.slice(0, at.text.length - more.length), more, at.after, signal));
  }
  /**
   * Takes away the letters `more` that stand behind `keep` before the cursor. Each key goes out only when the place is seen to be
   * the right one and the letter before it is gone, so that the cursor may jump at any moment without costing them a letter.
   * @param pause what comes before each of them, and gets what is still there  @param says is told that as well when a key went out just before they stepped in  @returns what is still there
   */
  async clears(keep, more, after, signal, pause, says) {
    const { now, pen } = this, letters = Math.min(4000, more.length + 60);
    for (let left = more, pressed = null, waited = false, since = Date.now(); ; ) {
      const at = await this.look(letters), same = !!at && (at.after === after || typeof after !== 'string'), is = same ? remains(at.text, keep, left) : null;
      if (is === '') return '';
      if (is === null || is === pressed) {
        // One key took more than one letter away, as with the spaces of a line, and what was theirs of it comes back.
        let lost = 0;
        if (same && is === null && pressed !== null) for (let n = 1; n <= 12 && n < keep.length && !lost; n++) if (remains(at.text, keep.slice(0, -n), '') === '') lost = n;
        if (lost) return (await this.step(signal, () => pen.input.type(keep.slice(-lost)))) ? '' : left;
        if (Date.now() - since > TAKES_MS || now.touched) {
          // The last key was still in time, most likely. Where it was not, its letter is found behind his place.
          if (pressed !== null && now.touched) says?.(left = graphemes(left).slice(0, -1).join(''));
          return left;
        }
        await sleep(15);
        continue;
      }
      left = is;
      if (pause && !waited) {
        await pause(left);
        [waited, pressed, since] = [true, null, Date.now()]; // and it is looked at once more, right before the key
        continue;
      }
      if (!(await this.step(signal, () => pen.input.combo(['backspace'])))) return left;
      [waited, pressed, since] = [false, is, Date.now()];
    }
  }
  /** Whether the last letter that he has typed is the one before the cursor, for that is what a backspace takes. A slow program is waited for. */
  async mine() {
    const { real } = this.now, last = exact(graphemes(real).at(-1));
    if (this.sees === false || !this.pen.behind) return true;
    for (const end = Date.now() + ASIDE_MS; ; await sleep(20)) {
      const at = await this.look();
      if (!at || (!at.text.trim() && !this.sees)) return !this.sees;
      const is = this.at(at, real);
      if ((is || (is === null && this.same(at) !== false)) && exact(at.text).endsWith(last)) return true;
      if (Date.now() > end) return false;
      this.slow();
    }
  }

  /** Puts the end of the text right by typing it again. A program that insists on its own word has its way until the end. */
  async put(fix, at, signal) {
    const { now, pen } = this, seen = at.text, name = bare(/^\s*\S*/.exec(fix.put)[0]) || ' ';
    const have = bare(/^\s*\S*/.exec(fix.was)[0]);
    if (this.mended.get(name) === have) return void this.takes(seen, at.after);
    this.mended.set(name, have);
    const { real } = now;
    const keep = seen.slice(0, seen.length - fix.was.length), left = fix.cut ? await this.clears(keep, seen.slice(keep.length), at.after, signal) : '';
    if (left) return void ([now.real, now.fresh] = [keep + left, true]); // interrupted while he was at it
    this.stands(real.slice(0, real.length - fix.put.length));
    this.seen(now.real, { text: keep, after: at.after });
    const letters = graphemes(fix.put);
    for (const [i, c] of letters.entries()) {
      if (!(await this.step(signal, () => (c === '\n' ? pen.input.combo(now.hand.soft ? ['shift', 'enter'] : ['enter']) : pen.input.type(c))))) return pen.rewind(letters.slice(i).join('')), void (now.fresh = true);
      this.stands(now.real + c);
    }
    this.lookedAt = 0;
    this.glance(true);
  }
  sent() {
    throw new Error('the box was empty after a line break, so that may have sent it. Nothing more was typed');
  }
  /** Presses enter, and looks whether what was typed is still there: in a chat it may be gone, and the rest must not follow. */
  async broken(press) {
    const { now } = this, look = this.sees !== false && bare(now.real).length > 2 && !this.unbroken;
    const was = look ? await this.next(null) : null;
    await press();
    if (!was?.trim()) return;
    const seen = await this.next(was);
    if (seen !== null && !seen.trim()) this.sent();
    this.unbroken = true; // the second one does the same as the first
  }

  /** An editor that begins a new line where the last one began: its spaces go, for ours follow. */
  async indented(signal) {
    for (let i = 0; i < 12; i++) {
      await sleep(30);
      if (signal?.aborted) throw new Aborted();
      const seen = await this.read(60), { now, pen } = this;
      if (!seen || now.touched || !/\n[ \t]+$/.test(seen) || !/\n$/.test(now.real) || fits(seen, now.real) === false || String(pen.input.foreground()) !== String(now.window)) return;
      await pen.input.combo(['backspace']);
    }
  }

  // --- counting ----------------------------------------------------------------------------------------------
  /** How much of `real` these last letters of the text are. */
  lengthOf(gone) {
    const { real } = this.now;
    return real.endsWith(gone) ? gone.length : cutBack(real, real.slice(0, Math.max(0, real.length - gone.length)), gone)?.raw ?? gone.length;
  }
  /** The letters `gone` at the end of the text as they stand in the program, which may have made one of three: { keep, more, after }; null when it cannot be read, { elsewhere } when this is another place. */
  async ending(gone) {
    if (!this.sees) return null;
    const { real } = this.now;
    let at = null;
    for (const end = Date.now() + TAKES_MS; ; await sleep(30)) {
      at = await this.look(Math.min(4000, gone.length + 80));
      const is = at && this.at(at, real); // a space further on, everything reads as it should, but for what stands behind it
      if (is || (is === null && at && this.same(at) !== false)) break;
      if (Date.now() > end || this.now.touched) return { elsewhere: true };
    }
    const cut = cutBack(at.text, real.slice(0, Math.max(0, real.length - this.lengthOf(gone))), gone)?.raw ?? graphemes(at.text).slice(-graphemes(gone).length).join('').length;
    return { keep: at.text.slice(0, at.text.length - cut), more: at.text.slice(at.text.length - cut), after: at.after };
  }

  /** Whether all of it has arrived at its place, once the last letter is out. What went elsewhere is still to come then. */
  async arrived(signal) {
    const { now, pen } = this, due = () => now.at < now.list.length || now.turns.length || pen.more?.();
    for (let i = 0; i < 4 && this.sees && !due(); i++) {
      await this.looking;
      await this.glance(true);
      if (this.lag && !this.trouble) await this.catches(signal, 0);
      if (!this.trouble && !now.touched) break;
      await pen.rest(0, signal, { always: true });
    }
    return !due();
  }

  // --- in the end ----------------------------------------------------------------------------------------------
  /** @returns { sure: whether it stands there as it was meant, or null when nobody can tell, wrong: [{ want, have }], mended: how many places were put right, } */
  async compare(signal) {
    const { now, pen } = this, meant = now.solid.slice(this.base).slice(-LONGEST), none = { sure: null, wrong: [], mended: 0 };
    if (bare(meant).length < 3 || (now.poured && !meant.trim())) return none;
    const all = async () => {
      if (this.sees === false) return pen.copied ? Promise.resolve(pen.copied(true)).catch(() => null) : null;
      const at = (await this.look(meant.length + 200)) ?? (await this.look(Math.min(meant.length + 200, 5000)));
      // Where something else follows than did, the cursor has moved, and what stands before it now is not all of it.
      if (at && this.same(at) === false && !strayed && !exact(at.text).endsWith(exact(meant).slice(-24))) (strayed = true), await pen.returned(signal);
      else return at && at.text;
      return this.read(Math.min(meant.length + 200, 5000));
    };
    let text = null, strayed = false;
    for (const end = Date.now() + 2500; ; await sleep(120)) {
      if (signal?.aborted) return none; // it is all there; only the comparison was cut short
      if (now.touched || String(pen.input.foreground()) !== String(now.window)) return none;
      text = await all();
      if (text !== null && spaced(text).endsWith(spaced(meant.slice(-text.length)).trim())) return { ...none, sure: true };
      if (text !== null && bare(text).endsWith(bare(meant.slice(-text.length)))) break; // only spaces are missing
      if (this.sees === false || Date.now() > end) break;
    }
    if (!text?.trim()) return none;
    const want = meant.length > text.length ? meant.slice(-text.length).replace(/^\S*\s/, '') : meant;
    let wrong = differences(want, this.from(text, want)), mended = 0;
    if (wrong && this.sees && pen.again) {
      // They were in there themselves, so another word may well be theirs, unless he has seen the program change it.
      const { mended: known } = this, own = (d) => !now.theirs || (known.has(bare(d.want)) && known.get(bare(d.want)) === bare(d.have));
      wrong = wrong.filter(own);
      // The words round a place are other ones once the place before it is put right, so what was not found is looked for again.
      for (let were = Infinity; wrong?.length && wrong.length < were && !now.touched && !signal?.aborted; ) {
        were = wrong.length;
        const done = await this.mends(wrong, signal);
        if (!done) break;
        mended += done;
        this.takes(meant);
        await sleep(150);
        await pen.returned(signal);
        text = await all();
        wrong = text ? differences(want, this.from(text, want))?.filter(own) ?? null : wrong;
        if (!text) break;
      }
    }
    return { ...none, mended, sure: !!wrong && !wrong.length, wrong: wrong ? wrong.map(({ want: a, have: b }) => ({ want: a, have: b })) : null };
  }
  /** Puts these places right, each by the words around it. @returns how many he has found */
  async mends(wrong, signal) {
    const { now, pen } = this;
    let slow = false, mended = 0;
    for (const d of wrong.filter((x, i) => x.whole && !(this.vague && !i && !x.before)).slice(0, 24)) {
      if (now.touched || signal?.aborted || slow) break;
      // Only words that stand there once, with those around them, so that it is surely this place.
      for (const n of [3, 9, 24]) {
        const line = (a) => [d.before.split(' ').slice(-n).join(' '), a, d.after.split(' ').slice(0, n).join(' ')].filter(Boolean).join(' ');
        if (!(await Promise.resolve(pen.again(line(d.have))).catch(() => false)) || now.touched) continue;
        await pen.agent.insert(line(d.want), signal, { plain: true });
        // Not before it is there may anything else be selected, or it would land in that.
        slow = true;
        for (const end = Date.now() + 2500; slow && Date.now() < end; await sleep(40)) slow = !bare((await this.read(line(d.want).length + 20)) || '').endsWith(bare(line(d.want)));
        mended++;
        break;
      }
    }
    return mended;
  }
  /** The part of a text that begins as this one does. */
  from(text, want) {
    const head = want.trim().slice(0, 24).split('\n')[0].split(/\s+/).slice(0, 4), guess = Math.max(0, text.length - want.length);
    let best = -1;
    for (const m of text.matchAll(/\S+/g)) {
      const here = text.slice(m.index, m.index + 60).split(/\s+/).slice(0, head.length);
      if (head.every((w, i) => bare(w) === bare(here[i] || '')) && (best < 0 || Math.abs(m.index - guess) < Math.abs(best - guess))) best = m.index;
    }
    if (best >= 0) return text.slice(best);
    // It does not begin as it was meant, and what stands before it may be theirs.
    let from = guess;
    while (from > 0 && /\S/.test(text[from - 1])) from--;
    this.vague = true;
    return text.slice(from);
  }
}

module.exports = { Watch, READS, NEXT };
