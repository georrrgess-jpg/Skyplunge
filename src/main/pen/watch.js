'use strict';
// Looks over the pen's shoulder: does the program show what was typed? Now and then, in the pauses, the
// words before the cursor are read and compared. A slow program is waited for. Letters that never arrived
// and words that the program has changed by itself are put right. When the cursor stands at another place,
// the pen takes its hands off. Where the text cannot be read, as in Google Docs, he goes by the window and
// the box that has the keyboard, and says so in the end.
const { Aborted } = require('../input');
const { bare, spaced, fits, mending, differences, cutBack, graphemes } = require('./match');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LOOK_MS = 450; // between two looks, at the least
const LETTERS = 10; // after which he looks, also within a word
const BEHIND = 9; // steps that a program may lag before he waits for it
const TRAIL = 90; // how far back he knows what stood there
const READS = 120;
const STUCK_MS = 9000; // a program that shows nothing new for so long
const ASIDE_MS = 700; // so long letters may take to show up when nothing else is typed
const CHANGED_MS = 170; // another word in the place of one is no letter on its way
const LONGEST = 24000; // letters that are compared in the end

/** The last letters with the space behind them, if there is one. */
const tail = (text) => spaced(`${text.slice(-14)}·`).slice(-9);

class Watch {
  constructor(pen, now) {
    Object.assign(this, { pen, now, steps: 0, askedAt: 0, lag: 0, trouble: false, looking: null, lookedAt: 0, hung: 0, blind: 0, strange: 0, base: 0, mended: new Map(), copyAt: -1, copySaid: null });
    this.sees = pen.behind ? null : false; // nobody knows before some letters stand there
    this.trail = [{ n: 0, real: now.real }];
    this.good = now.real; // what he has seen to stand there last
    this.box = null;
    this.over = false;
  }
  end() {
    this.over = true;
  }

  // --- what should stand there ---------------------------------------------------------------------
  /** So it stands there now. @param look he looks at the next chance */
  stands(real, look = false) {
    this.now.real = real;
    this.steps++;
    this.trail.push({ n: this.steps, real });
    if (this.trail.length > TRAIL) this.trail.shift();
    if (look) this.lookedAt = 0;
    if (look || this.steps - this.askedAt >= LETTERS || /[\s.,;:!?)]$/.test(real)) this.glance();
  }
  /** Nobody knows how it looks now, as after a table. */
  lost() {
    this.now.real = '';
    this.base = this.now.solid.length;
    this.trail = [{ n: ++this.steps, real: '' }];
    this.lag = 0;
    this.good = '';
  }
  /** The words by which his place is known: those of this line, or some more when it has only just begun. */
  words() {
    const { real } = this.now, line = real.slice(real.lastIndexOf('\n') + 1), words = (line.trim().length > 5 ? line : real).slice(-40);
    return words.trim().length < 3 ? '' : words;
  }

  // --- looking ----------------------------------------------------------------------------------------
  async read(letters = READS) {
    const r = this.pen.behind ? await Promise.resolve(this.pen.behind(letters)).catch(() => null) : null;
    return typeof r?.text === 'string' ? r.text : null;
  }

  /** One look, beside the typing. */
  glance(force = false) {
    if (this.looking) return this.looking;
    if (!force && Date.now() - this.lookedAt < LOOK_MS) return null;
    if (this.sees === false && !this.pen.field) return null;
    this.lookedAt = Date.now();
    this.askedAt = this.steps;
    const asked = this.steps;
    if (this.pen.input.raw?.responsive?.(this.now.window) === false) this.hung = Date.now();
    this.looking = (this.sees === false ? this.atBox() : this.atText(asked)).catch(() => {}).finally(() => (this.looking = null));
    return this.looking;
  }

  async atText(asked) {
    const seen = await this.read();
    if (this.over) return;
    const enough = bare(this.now.real).length >= 4;
    if (seen === null || (!seen.trim() && enough && this.sees !== true)) {
      if (seen === null && this.pen.field) await this.atBox();
      if (!enough) return;
      // A program that could be read a moment ago has something selected, or the keyboard is somewhere else.
      if (++this.blind >= (this.sees ? 2 : 4)) this.sees ? (this.trouble = true) : (this.sees = false);
      return;
    }
    this.blind = 0;
    // The newest state that it shows. What was typed since the question does not count as lag.
    let known = false;
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const t = this.trail[i], is = fits(seen, t.real);
      if (is === null) continue;
      known = true;
      if (!is) continue;
      this.sees = true;
      this.good = t.real;
      this.lag = Math.max(0, asked - t.n);
      const { now } = this;
      now.brake = this.lag > 4 ? Math.min(4, now.brake * 1.25) : Math.max(1, now.brake * 0.96);
      return;
    }
    if (known) this.trouble = true;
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
    // The answer is overdue: not much more goes out before it is there.
    if (this.looking && this.steps - this.askedAt > LETTERS + 2 && Date.now() - this.lookedAt < 900) {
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
      const seen = await this.read();
      if (seen !== null && (seen.trim() || this.sees)) {
        const is = fits(seen, now.real);
        if (is) {
          [this.sees, this.good] = [true, now.real];
          await this.spaces(seen);
        }
        // They have changed something further up in the line, and that is fine.
        const near = bare(now.real).slice(-16);
        if (is === false && near.length === 16 && bare(seen).endsWith(near)) return this.takes(seen), true;
        return is;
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
  /** Whether this is his place although the last letters had not all arrived when they stepped in. They are put right then. */
  async almost() {
    const seen = this.since() ? await this.read() : null, fix = seen && mending(seen, this.now.real), less = fix ? bare(fix.put).length - bare(fix.was).length : 0;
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
  async spaces(seen) {
    const { now, pen } = this, ends = (t) => /\s*$/.exec(t)[0].length, missing = ends(now.real) - ends(seen), free = () => !now.touched || now.yields;
    if (missing <= 0 || ends(seen) === seen.length) return;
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
  /** From now on it counts as it stands there. */
  takes(seen) {
    this.now.real = seen.replace(/\r\n?/g, '\n');
    this.trail = [{ n: ++this.steps, real: this.now.real }];
    this.good = this.now.real;
  }

  // --- something is not as it was typed ------------------------------------------------------------------
  async settle(signal) {
    const { now, pen } = this, began = Date.now(), away = () => signal?.aborted || now.touched || now.waits || String(pen.input.foreground()) !== String(now.window);
    this.trouble = false;
    await this.looking;
    let seen = null, was, since = Date.now();
    for (;;) {
      await sleep(90);
      if (signal?.aborted) throw new Aborted();
      if (away()) return void (now.fresh = true);
      seen = await this.read();
      if (seen !== null && fits(seen, now.real) !== false) {
        [this.lag, this.sees, this.good] = [0, true, now.real];
        return;
      }
      if (seen !== was) [was, since] = [seen, Date.now()];
      const fix = seen === null ? null : mending(seen, now.real), other = fix && bare(fix.was).length > bare(this.since()).length;
      if (Date.now() - since > (other ? CHANGED_MS : ASIDE_MS) || Date.now() - began > STUCK_MS) break;
    }
    const moved = () => Object.assign(now, { touched: 'moved', pressed: Date.now() });
    if (seen === null) return void moved();
    if (!seen.trim() && now.real.endsWith('\n')) this.sent();
    const lately = bare(this.since()), fix = mending(seen, now.real), there = fix && bare(fix.was), less = fix && bare(fix.put).length - there.length;
    // Another word stands there than the one he has typed, or a letter or two did not arrive.
    if (fix && fix.cut <= 90 && (!lately.endsWith(there) || less <= 2)) return this.put(fix, seen, signal);
    // More than that is missing. Either the cursor is somewhere else: what he has typed there goes again, and he goes back.
    const gone = await this.takesBack(seen, signal);
    if (gone === null) return;
    if (!(await pen.returned(signal))) {
      // Or it was lost, when nothing of it is to be found.
      const left = await this.read(), lost = left !== null && !now.touched && mending(left, now.real);
      return lost && bare(lost.put) && !bare(lost.was) && !(await this.stood(lost.put)) ? this.put(lost, left, signal) : void moved();
    }
    // One of those may have been a letter that stood there before, and then his own still stands here.
    for (const c of graphemes(gone).slice(0, 2)) {
      const due = now.list[now.at]?.text?.slice(now.done), at = await this.read();
      if (!due?.startsWith(c) || !(await this.step(signal, () => pen.input.combo(['right'])))) return;
      const next = await this.next(at);
      if (next !== null && tail(next) === tail(now.real + c)) {
        now.done += c.length;
        this.stands(now.real + c);
      } else return void (next !== null && graphemes(next).at(-1) !== graphemes(now.real).at(-1) && (await pen.input.combo(['left'])));
    }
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
  /** Takes away what went to a wrong place: the letters before the cursor there that are the last ones he typed. @returns them, or null when he was interrupted */
  async takesBack(seen, signal) {
    const { now, pen } = this, mine = graphemes(this.since()), there = graphemes(seen);
    let n = 0;
    while (n < mine.length && n < there.length && (mine.at(-1 - n) === there.at(-1 - n) || (bare(mine.at(-1 - n)) === bare(there.at(-1 - n)) && mine.at(-1 - n) !== '\n'))) n++;
    const gone = n ? mine.slice(-n).join('') : '';
    for (let i = 0; i < n; i++) if (!(await this.step(signal, () => pen.input.combo(['backspace'])))) return null;
    if (n) {
      this.stands(now.real.slice(0, now.real.length - gone.length));
      pen.rewind(gone);
    }
    return gone;
  }

  /** Puts the end of the text right by typing it again. A program that insists on its own word has its way until the end. */
  async put(fix, seen, signal) {
    const { now, pen } = this, name = bare(/^\s*\S*/.exec(fix.put)[0]) || ' ';
    const have = bare(/^\s*\S*/.exec(fix.was)[0]);
    if (this.mended.get(name) === have) return void this.takes(seen);
    this.mended.set(name, have);
    const { real } = now;
    for (let i = 0; i < fix.cut; i++) if (!(await this.step(signal, () => pen.input.combo(['backspace'])))) return this.halfway(seen, i);
    this.stands(real.slice(0, real.length - fix.put.length));
    for (const c of graphemes(fix.put)) {
      if (!(await this.step(signal, () => (c === '\n' ? pen.input.combo(now.hand.soft ? ['shift', 'enter'] : ['enter']) : pen.input.type(c))))) return this.halfway(now.real, 0);
      this.stands(now.real + c);
    }
    this.lookedAt = 0;
    this.glance(true);
  }
  /** Interrupted while he was at it: what stands there now has to be read anew. */
  halfway(shown, gone) {
    const chars = Array.from(shown);
    this.now.real = chars.slice(0, chars.length - gone).join('');
    this.now.fresh = true;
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
      if (!seen || now.touched || !/\n[ \t]+$/.test(seen) || !/\n$/.test(now.real) || String(pen.input.foreground()) !== String(now.window)) return;
      await pen.input.combo(['backspace']);
    }
  }

  // --- counting ----------------------------------------------------------------------------------------------
  /** How much of `real` these last letters of the text are. */
  lengthOf(gone) {
    const { real } = this.now;
    return real.endsWith(gone) ? gone.length : cutBack(real, real.slice(0, Math.max(0, real.length - gone.length)), gone)?.raw ?? gone.length;
  }
  /** How many letters they are in the program, which may have made one of three; null when it cannot be read. */
  async count(gone) {
    if (!this.sees) return null;
    const { real } = this.now, seen = await this.read(Math.min(4000, gone.length + 80));
    return seen ? cutBack(seen, real.slice(0, Math.max(0, real.length - this.lengthOf(gone))), gone)?.letters ?? null : null;
  }

  // --- in the end ----------------------------------------------------------------------------------------------
  /** @returns { sure: whether it stands there as it was meant, or null when nobody can tell, wrong: [{ want, have }], mended: how many places were put right, } */
  async compare(signal) {
    const { now, pen } = this, meant = now.solid.slice(this.base).slice(-LONGEST), none = { sure: null, wrong: [], mended: 0 };
    if (bare(meant).length < 3 || (now.poured && !meant.trim())) return none;
    const all = async () => {
      if (this.sees === false) return pen.copied ? Promise.resolve(pen.copied(true)).catch(() => null) : null;
      return (await this.read(meant.length + 200)) ?? this.read(Math.min(meant.length + 200, 5000));
    };
    let text = null;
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
      let slow = false;
      for (const d of wrong.filter((x, i) => x.whole && !(this.vague && !i && !x.before)).slice(0, 24)) {
        if (now.touched || signal?.aborted || slow) break;
        // Only words that stand there once, with those around them, so that it is surely this place.
        for (const n of [3, 9]) {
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
      if (mended) {
        this.takes(meant);
        await sleep(150);
        await pen.returned(signal);
        text = await all();
        wrong = text ? differences(want, this.from(text, want))?.filter(own) ?? null : wrong;
      }
    }
    return { ...none, mended, sure: !!wrong && !wrong.length, wrong: wrong ? wrong.map(({ want: a, have: b }) => ({ want: a, have: b })) : null };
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

module.exports = { Watch };
