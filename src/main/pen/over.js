'use strict';
// A text that stands in a document is rewritten in front of their eyes: sentence by sentence, each old one is selected and
// the new one typed over it. The new text is finished and checked before the first key. What stays the same is not touched.
//
// It is their text, so he looks before every sentence that exactly this one is selected. When that cannot be made sure, he
// stops, and nothing is half done: the sentence he was in is put back as it was. Their own text stays in memory and in
// typing.json until it is over, and one undo brings all of it back in one step.
const { Aborted } = require('../input');
const { toRich } = require('../markup');
const { unmarked } = require('../text/marks');
const { isProtected } = require('../private-view');
const { graphemes } = require('./match');
const { units, bare } = require('./units');

const MARKS = /\*\*|`|\]\(|^\s{0,3}#{1,6}\s|^\s*\||^\s*(?:[-*•]|\d{1,3}[.)])\s|(?<![\w*])\*(?=\S)/m;
const SHOWS_MS = 700; // so long a program may take to show what is selected
const WIDER = 2; // sentences more that are typed again when one stands there twice
const BY_KEYS = 1500; // letters that are selected with the keys where nothing else is possible
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const squash = (t) => String(t || '').replace(/\s+/g, '');
const plain = (t) => unmarked(t).replace(/^(\s*)• /gm, '$1');

/** Which of two rows of sentences are the same: [[i, j], ...], the most there are, in order. */
function alike(a, b) {
  const n = a.length, m = b.length, best = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)), out = [];
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i][j] = a[i] === b[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (a[i] === b[j]) out.push([i++, j++]);
    else if (best[i + 1][j] >= best[i][j + 1]) i++;
    else j++;
  }
  return out;
}

/**
 * The way from one text to the other. @param pairs as ../text/compare.js makes them, when somebody has done that already
 * @returns [{ was, is, same }] that join to both texts, but for the spaces between two sentences, which stay as they were
 */
function steps(was, is, pairs = null) {
  const out = [], a = units(was), b = units(is), say = (text) => (u) => text.slice(u.from, u.to);
  let list; // [[from, to] in the one, [from, to] in the other]
  if (pairs?.length) list = pairs.filter((p) => p.was && p.is).map((p) => [p.was, p.is]);
  else {
    const at = alike(a.map(say(was)), b.map(say(is))), part = (i0, i1, j0, j1) => {
      if (i0 === i1 && j0 === j1) return [];
      const span = (all, x, y, text) => (x === y ? [all[x]?.from ?? text.length, all[x]?.from ?? text.length] : [all[x].from, all[y - 1].to]);
      if (i1 - i0 === j1 - j0) return Array.from({ length: i1 - i0 }, (_, k) => [[a[i0 + k].from, a[i0 + k].to], [b[j0 + k].from, b[j0 + k].to]]);
      return [[span(a, i0, i1, was), span(b, j0, j1, is)]];
    };
    let i = 0, j = 0;
    list = [];
    for (const [x, y] of [...at, [a.length, b.length]]) {
      list.push(...part(i, x, j, y));
      if (x < a.length) list.push([[a[x].from, a[x].to], [b[y].from, b[y].to]]);
      [i, j] = [x + 1, y + 1];
    }
  }
  const add = (w, n) => {
    if (!w && !n) return;
    const last = out.at(-1), same = w === n;
    if (last && ((same && last.same) || (!same && (!last.same && (!w.trim() || !last.was.trim() || !n.trim() || !last.is.trim()))))) (last.was += w), (last.is += n);
    else out.push({ was: w, is: n, same });
  };
  let i = 0, j = 0;
  for (const [[a0, a1], [b0, b1]] of [...list, [[was.length, was.length], [is.length, is.length]]]) {
    if (a0 < i || b0 < j) continue;
    add(was.slice(i, a0), is.slice(j, b0));
    add(was.slice(a0, a1), is.slice(b0, b1));
    [i, j] = [a1, b1];
  }
  // Nothing can be selected where nothing stands, and nothing typed where nothing is to come: such a piece goes with the one beside it.
  for (let k = 0; k < out.length; k++) {
    const s = out[k];
    if (s.same || (s.was.trim() && s.is.trim())) continue;
    const near = k && (out[k - 1].was + out[k - 1].is).trim() ? k - 1 : k + 1 < out.length ? k : -1;
    if (near < 0) {
      if (!k) continue;
    }
    const at = near < 0 ? k - 1 : near, [x, y] = [out[at], out[at + 1]], was2 = x.was + y.was, is2 = x.is + y.is;
    out.splice(at, 2, { was: was2, is: is2, same: was2 === is2 });
    k = Math.max(-1, at - 2);
  }
  // Spaces stay as theirs are. Where a paragraph begins or ends elsewhere, the two sentences go together.
  const ends = (t) => /\s*$/.exec(t)[0], breaks = (t) => (/\n/.test(t) ? 1 : 0);
  for (let k = 0; k + 1 < out.length; k++) {
    const [x, y] = [out[k], out[k + 1]];
    if (breaks(ends(x.was)) !== breaks(ends(x.is)) || breaks(/^\s*/.exec(y.was)[0]) !== breaks(/^\s*/.exec(y.is)[0])) out.splice(k--, 2, { was: x.was + y.was, is: x.is + y.is, same: false });
  }
  return out.filter((s) => s.was || s.is).map((s) => (s.same ? s : { ...s, is: /^\s*/.exec(s.was)[0] + s.is.trim() + ends(s.was) }));
}

class Over {
  /** @param deps { pen, input, uia, agent, app: () => what is in front, keep: (text, about) => keeps their own text until it is over, drop, copied: () => what is selected, by way of the clipboard, times } */
  constructor(deps) {
    Object.assign(this, { times: {} }, deps);
  }

  /** Whether exactly these words are selected, as far as Windows tells. @returns true, false, or null when it does not */
  async shows(s, words) {
    for (const end = Date.now() + (this.times.shows || SHOWS_MS); ; await sleep(40)) {
      const r = await Promise.resolve(this.uia.selection?.(s.win.id)).catch(() => null);
      if (r?.password) return false;
      if (!r || r.known === false) return null;
      if (squash(r.text) === squash(words)) return true;
      if (Date.now() > end) return false;
    }
  }
  async selects(s, words) {
    if (!words.trim() || !(await Promise.resolve(this.uia.again?.(words)).catch(() => false))) return false;
    return (await this.shows(s, words)) !== false;
  }

  /**
   * @param s where it stands, as ../text/selected.js has taken it: { win, rich, told, seen, editable, since }
   * @param o { was, is: the two texts, with marks when `rich`, pairs, rich }
   * @returns null when nothing was touched, or { whole, did, of, stopped, now, answer, undo }
   */
  async write(s, { was, is, pairs = null, rich = !!s.rich }, { signal, style } = {}) {
    const { pen, input } = this, trail = /\s*$/.exec(was)[0];
    was = was.replace(/\r\n?/g, '\n').trim();
    is = is.replace(/\r\n?/g, '\n').trim();
    if (!was || !is || was === is || s.cell || s.terminal || s.editable === false || isProtected(s.win.id) || !this.here(s) || (await this.uia.focusedIsPassword?.())) return null;
    const list = steps(was, is, pairs), all = list.filter((x) => !x.same), look = rich ? plain : (t) => t;
    const job = { s, list, was, rich, look, of: all.length, did: 0, touched: 0, signal, style, trail };
    const on = (p) => p?.pressed && !pen.onBob(p) && (job.touched = Date.now());
    input.on('user', on);
    this.keep?.(was, s);
    let why = '';
    try {
      // Where the program lets nobody select anything, what they have selected themselves is all there is, and it is typed anew.
      const begins = await this.reach(job, all[0]);
      if (!begins) {
        if (s.told || !this.still(s, job)) return null;
        return await this.anew(job, is);
      }
      for (const one of all) {
        job.label = `Rewriting it live, ${job.of === 1 ? 'one sentence' : `sentence ${job.did + 1} of ${job.of}`}`;
        if (signal?.aborted) break;
        if (one.done) continue; // it went with the one before, as it stood there twice
        const what = one === all[0] ? begins : await this.reach(job, one);
        if (!what) {
          why = 'changed';
          break;
        }
        if (!(await this.type(job, what))) break;
        for (const x of what.mine) (x.done = true), job.did++;
        // The program may have put a word of its own there, and by what stands there it is found again.
        if (what.stood && what.mine.length === 1 && what.was === one.was) one.is = /^\s*/.exec(one.is)[0] + what.stood.trim() + /\s*$/.exec(one.is)[0];
      }
    } catch (e) {
      if (!(e instanceof Aborted) && !signal?.aborted) why = e.message || 'failed';
    } finally {
      input.off('user', on);
      this.drop?.();
    }
    return this.told(job, why);
  }

  here(s) {
    return String(this.input.foreground()) === String(s.win.id);
  }
  /** What they had selected is still selected: nobody has touched anything since it was taken. */
  still(s, job) {
    return !job.touched && this.here(s) && (this.untouched ? this.untouched(s) : true);
  }

  /** Selects the next one. When it stands there twice, it is taken together with its neighbours. @returns what is selected now and what goes there, or null */
  async reach(job, one) {
    const { s, list, look } = job;
    if (!this.here(s)) return null;
    if (await this.selects(s, look(one.was).trim())) return { ...one, mine: [one] };
    const i = list.indexOf(one);
    for (let n = 1; n <= WIDER; n++) {
      // What stands around it is new already, or still as it was.
      const part = list.slice(Math.max(0, i - n), i + n + 1), now = part.map((x) => (x.done ? x.is : x.was)).join('');
      if (await this.selects(s, look(now).trim())) return { was: now, is: part.map((x) => (x.same ? x.was : x.is)).join(''), mine: part.filter((x) => !x.same && !x.done) };
    }
    return null;
  }

  /** Types it over what is selected. @returns whether it is there; when not, the old one is */
  async type(job, what) {
    const { was, is } = what, { s, signal } = job, { pen, input } = this, text = is.trim();
    if (!this.here(s) || signal?.aborted) return false;
    // Bold words and lists go in finished, as the same letters typed would lose them or come out as stars.
    if (job.rich && (MARKS.test(is) || MARKS.test(was))) {
      await this.agent.insert({ ...toRich(text), source: text }, signal);
      return true;
    }
    const first = graphemes(text.slice(0, 24))[0];
    await input.type(first);
    if (text === first) return true;
    try {
      const did = await pen.write(text.slice(first.length), { signal, patient: true, style: job.style, part: { inside: true, typed: first, label: job.label } });
      if (did?.text?.trim() && did.text.trim() !== text) what.stood = did.text;
      return true;
    } catch (e) {
      await this.back(job, { was: was.trim(), stands: e.stands ?? first });
      throw e;
    }
  }

  /** The sentence that he was in is put back as it was. */
  async back(job, { was, stands }) {
    const { s, rich } = job, { uia } = this, text = stands.replace(/\s+$/, '');
    if (!this.here(s)) this.input.focusWindow?.(s.win.id);
    if (!this.here(s)) return false;
    // A space behind the last word is not selected along with it, so it goes first.
    if (text && text !== stands && !job.touched && (await Promise.resolve(uia.before?.(stands)).catch(() => null)) === true) {
      for (const _ of graphemes(stands.slice(text.length))) await this.input.combo(['backspace']);
      stands = text;
    }
    const before = await Promise.resolve(uia.before?.(stands, { select: true })).catch(() => null);
    const there = before === true && (await this.shows(s, text)) !== false ? true : text.length > 12 && (await this.selects(s, text));
    if (!there) {
      // Only what can be counted is taken back, and only when the cursor is still behind it.
      if (before === false || job.touched || graphemes(stands).length > 600) return (job.half = true), false;
      for (const _ of graphemes(stands)) await this.input.combo(['backspace']);
    }
    await this.agent.insert(rich ? { ...toRich(was), source: was } : { text: was });
    return true;
  }

  /** The whole selection is typed anew, where the program lets nobody select a part of it. A stop puts the rest of the old text behind what is new. */
  async anew(job, is) {
    const { s, signal, list, rich, trail } = job, { pen, input } = this, text = rich ? is : job.look(is), first = graphemes(text.slice(0, 24))[0];
    const of = list.filter((x) => !x.same).length, blind = (now, did, stopped) => this.result({ job, now, did, of, stopped, blind: true });
    if (/^[*#`|]/.test(text)) {
      await this.agent.insert({ ...toRich(text), source: text }, signal);
      return blind(is, of, false);
    }
    await input.type(first);
    try {
      await pen.write(text.slice(first.length), { signal, patient: true, style: job.style, part: { inside: true, typed: first, label: 'Rewriting it live' } });
      if (trail.includes('\n')) await this.agent.insert({ text: trail });
      return blind(is, of, false);
    } catch (e) {
      const stands = e.stands ?? first;
      let at = 0, i = 0, did = 0;
      while (i < list.length && at + job.look(list[i].is).length <= stands.length) (at += job.look(list[i].is).length), (did += list[i].same ? 0 : 1), i++;
      for (const _ of graphemes(stands.slice(at))) await input.combo(['backspace']);
      const rest = list.slice(i).map((x) => x.was).join('');
      if (rest) await this.agent.insert(rich && MARKS.test(rest) ? { ...toRich(rest), source: rest } : { text: rest });
      if (!(e instanceof Aborted) && !signal?.aborted) console.error('Live where it stands:', e.message);
      return blind(list.map((x, k) => (k < i ? x.is : x.was)).join(''), did, true);
    }
  }

  told(job, why) {
    const { list, did, of } = job, now = list.map((x) => (x.same || !x.done ? x.was : x.is)).join('');
    if (!did && why === 'changed') return null;
    return this.result({ job, now, did, of, stopped: did < of, why });
  }

  result({ job, now, did, of, stopped, why = '', blind = false }) {
    const { s, was, rich, look } = job, some = `${did} of ${of} ${of === 1 ? 'sentence' : 'sentences'} ${did === 1 ? 'is' : 'are'} new`, own = did ? ' Say “undo” for your own text.' : '';
    const out = {
      whole: !stopped, did, of, stopped, now, half: !!job.half, why,
      answer: !stopped ? 'It’s rewritten where it stood.' : job.half ? `I stopped, and one sentence may be half done. ${own.trim()}` : why === 'changed' ? `The text there has changed, so I stopped. ${some}.${own}` : did ? `Stopped. ${some}.${own}` : 'Stopped. It’s your own text again.',
      undone: false,
      /** Their own text, all of it in one step. @returns whether it is there again */
      undo: async (signal) => {
        if (out.undone) return true;
        if (!this.here(s)) this.input.focusWindow?.(s.win.id);
        if (!this.here(s) || signal?.aborted || (await this.uia.focusedIsPassword?.())) return false;
        const words = look(now).trim();
        if (!(await this.selects(s, words)) && !(blind && (await this.byKeys(words)))) return false;
        if (signal?.aborted || !this.here(s)) return false;
        await this.agent.insert(rich ? { ...toRich(was), source: was } : { text: was }, signal);
        return (out.undone = true);
      },
    };
    return out;
  }

  /** Selects what he has typed last with the keys alone, and looks by way of the clipboard whether that is what is selected. */
  async byKeys(words) {
    const n = graphemes(words).length;
    if (!this.copied || n > BY_KEYS) return false;
    for (let i = 0; i < n; i++) await this.input.combo(['shift', 'left']);
    const text = await Promise.resolve(this.copied()).catch(() => null);
    if (text !== null && squash(text) === squash(words)) return true;
    await this.input.combo(['right']);
    return false;
  }
}

module.exports = { Over, steps };
