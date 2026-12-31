// What stands under the picture of an explanation: the sentence that is spoken, word by word, the new words with their
// meanings, where one is, and the buttons to stop, go back, go on and want more. It shows what it is told; when the next
// scene comes is decided elsewhere. What comes at the end is in canvas-finale.js.
import { Finale } from './canvas-finale.js';

const SIGNS = {
  back: 'M15 6l-6 6 6 6', next: 'M9 6l6 6-6 6', play: 'M8.5 5.8v12.4l10-6.2z', pause: 'M9 6v12M15 6v12', again: 'M5 12a7 7 0 1 0 2.4-5.3M5 4.5v4h4',
  down: 'M7 14.5l5-5 5 5', print: 'M7.5 9V4.500h9V9M7.500 17H5.500A1.500 1.500 0 0 1 4 15.500v-5A1.500 1.500 0 0 1 5.500 9h13a1.500 1.500 0 0 1 1.500 1.500v5a1.500 1.500 0 0 1-1.500 1.500h-2M7.500 14h9v5.500h-9z', check: 'M5.5 12.5l4.3 4.3L18.5 8', close: 'M7 7l10 10M17 7L7 17',
  deeper: 'M12 4.5v13M6.5 12l5.500 5.500 5.500-5.500M6 20.500h12', simpler: 'M5 7.500h14M7.500 12h9M10 16.500h4', example: 'M7 4.500h10v15l-5-3.500-5 3.500z', ask: 'M9.300 9.300a2.800 2.800 0 1 1 4.200 2.500c-.9.6-1.500 1.200-1.500 2.300M12 17.500v.1M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17z',
  cards: 'M8.500 8h9A1.500 1.500 0 0 1 19 9.500v8a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 7 17.500v-8A1.500 1.500 0 0 1 8.500 8zM5 15V6.500A1.500 1.500 0 0 1 6.500 5H15', guide: 'M12 7.200C10.200 5.900 7.800 5.400 4.500 5.500v12.200c3.300-.1 5.700.4 7.500 1.700 1.800-1.300 4.200-1.800 7.500-1.700V5.500c-3.300-.1-5.700.4-7.500 1.700zM12 7.200v12.200', hand: 'M4.500 8h6M15.500 8h4M4.500 16h3M12.500 16h7M13 5.800v4.400M10 13.800v4.400', practise: 'M15.500 5.500l3 3L9 18l-4 1 1-4zM13 8l3 3',
};
const LEAD = 8; // letters, about half a second: so long an entrance takes
const NS = 'http://www.w3.org/2000/svg';
function sign(name) {
  const svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  svg.append(p);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', SIGNS[name]);
  return svg;
}
const make = (tag, set = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), set);
  n.append(...kids);
  return n;
};
/** A button with a sign, with words, or with both. */
function button(className, fn, { name = '', words = '', label = '' } = {}) {
  const b = make('button', { type: 'button', className, ...(label ? { title: label } : {}) }, ...(name ? [sign(name)] : []), ...(words ? [make('span', { textContent: words })] : []));
  if (label) b.setAttribute('aria-label', label);
  b.addEventListener('click', fn);
  return b;
}
const key = (name, label, fn) => button(`key ${name}`, fn, { name, label });

const MORE = [['deeper', 'Go deeper', 'D'], ['simpler', 'Simpler', 'S'], ['example', 'Example', 'E'], ['ask', 'Ask about this', 'Q']];
const LEVELS = ['In a sentence', 'The idea', 'How it works', 'The details'];
const REST = [['another', 'Another way'], ['analogy', 'Compare it with something'], ['why', 'Why is it so?'], ['steps', 'Step by step']];

export class Player {
  /** @param root an empty element  @param act(name, i) a button was pressed  @param light(ids) shows what is spoken of  @param reach(letter) the words have come so far  @param seek(letter, cues) the picture as it is at that letter, also backwards  @param words(el, nodes) puts other words into something (a saved page has no motion.js)  @param calm() no motion wanted */
  constructor({ root, act, light, reach = () => {}, seek = () => {}, words = (el, nodes) => el.replaceChildren(...nodes), calm = () => false }) {
    Object.assign(this, { root, act, light, reach, seek, put: words, calm });
    this.now = null;
    this.said = make('p', { className: 'said' });
    this.said.setAttribute('aria-live', 'off'); // it is spoken already
    this.terms = make('dl', { className: 'terms', hidden: true });
    this.told = make('div', { className: 'told' }, this.said, this.terms);
    this.aside = make('div', { className: 'aside', hidden: true }); // a guess, or what follows without a part, in the place of the words
    this.path = make('nav', { className: 'path', hidden: true });
    this.path.setAttribute('aria-label', 'Where you are');
    this.beads = make('div', { className: 'beads' });
    this.beads.setAttribute('role', 'group');
    this.beads.setAttribute('aria-label', 'Explanation steps');
    this.toggle = key('pause', 'Pause', () => this.press());
    this.next = key('next', 'Next', () => act('next'));
    this.where = button('where', () => this.open(this.chapters), { words: ' ', name: 'down' });
    this.where.setAttribute('aria-haspopup', 'true');
    this.pace = button('pace', () => act('speed'), { words: '1×' });
    this.tryIt = button('chip try', () => act('try'), { name: 'hand', words: 'Try it yourself' });
    this.tryIt.hidden = true;
    this.chips = make('div', { className: 'chips' }, this.tryIt, ...MORE.map(([name, words, k]) => {
      const b = button(`chip ${name}`, () => this.want(name), { name, words });
      b.title = `${words} (${k})`;
      return b;
    }));
    this.others = button('chip others', () => this.open(this.rest), { words: 'More', name: 'down' });
    this.others.setAttribute('aria-haspopup', 'true');
    this.chips.append(this.others);
    this.chapters = make('div', { className: 'sheet chapters rim', hidden: true });
    this.rest = make('div', { className: 'sheet rest rim', hidden: true }, button('try', () => (this.open(null), act('try')), { words: 'Try it yourself' }), ...[...MORE, ...REST].map(([name, words]) => button(name, () => this.want(name), { words })), ...LEVELS.map((words, i) => button('level', () => (this.open(null), act('level', i + 1)), { words })));
    this.end = make('div', { className: 'finale', hidden: true });
    this.reel = make('div', { className: 'reel' }, key('back', 'Back', () => act('back')), this.toggle, this.next, this.beads, this.where, this.pace, this.chips);
    this.reel.setAttribute('role', 'group');
    this.reel.setAttribute('aria-label', 'Explanation controls');
    root.replaceChildren(this.path, this.told, this.aside, this.end, this.reel, this.chapters, this.rest);
    if (globalThis.ResizeObserver) new ResizeObserver(() => this.settle()).observe(root);
    this.pull();
    root.addEventListener('focusout', (e) => e.relatedTarget && !e.relatedTarget.closest('.sheet') && this.open(null));
  }

  press() {
    if (!this.now) return;
    this.act(this.now.over ? 'again' : this.now.playing ? 'pause' : 'play');
  }
  /** At the end it is about all of it, else about the scene that is on. */
  want(name) {
    this.open(null);
    if (this.now) this.act(name, this.now.over ? undefined : this.now.i);
  }

  /** One of the lists over the buttons, or none. */
  open(sheet) {
    for (const s of [this.chapters, this.rest]) {
      const on = s === sheet && s.hidden;
      s.hidden = !on;
      const from = s === this.chapters ? this.where : this.others;
      from.setAttribute('aria-expanded', String(on));
      if (on && this.reel.clientWidth) s.style.right = `${Math.max(14, Math.min(this.reel.clientWidth - s.offsetWidth, this.reel.offsetLeft + this.reel.clientWidth - from.offsetLeft - from.offsetWidth))}px`;
      if (on) (s.querySelector('[aria-current]') || [...s.children].find((b) => b.offsetHeight))?.focus({ preventScroll: true });
    }
  }

  /** What has no room goes into the list, one after the other. Measured, as words can be of any size. */
  settle() {
    const { reel } = this;
    if (!reel.isConnected || !reel.clientWidth) return;
    for (const cls of ['reel', 'reel some', 'reel some few', 'reel some few least']) {
      reel.className = cls;
      if (reel.scrollWidth <= reel.clientWidth + 1) break;
    }
    this.terms.style.maxHeight = '';
  }

  /**
   * @param s { i, n, titles, text, marks: [{ from, to, ids }], ms how long the sentence takes, at how much of it is over, playing, hold: it is about to begin, over,
   *   terms: [{ of, text }], path: [titles above this one], speed, end: see canvas-finale.js, live: false for a page of its own }
   */
  show(s) {
    const was = this.now;
    this.now = s;
    this.from = performance.now() - (s.at || 0);
    if (!was || was.text !== s.text || was.i !== s.i) {
      let at = 0;
      this.words = s.text.split(/(\s+)/).map((w) => {
        const span = make('span', { textContent: w });
        span.at = at;
        at += w.length;
        return span;
      });
      this.put(this.said, this.words);
      this.said.scrollTop = 0;
    }
    const g = s.guessed, list = (q) => String([...(q?.terms || []).map((t) => t.of), q?.guessed?.said]);
    if (list(was) !== list(s) || !was) {
      this.terms.hidden = !s.terms?.length && !g;
      this.terms.replaceChildren(...(s.terms || []).map((t) => make('div', {}, make('dt', { textContent: t.of }), make('dd', { textContent: t.text }))),
        ...(g ? [make('div', { className: 'guessed' }, make('dt', { textContent: 'Your guess' }), make('dd', { textContent: g.right ? `${g.said}. That is what happens.` : `${g.said}. What happens: ${g.answer}.` }))] : []));
    }
    this.besides(s.aside, was?.aside);
    if (!was || was.n !== s.n || String(was.titles) !== String(s.titles)) this.list(s);
    [...this.beads.children].forEach((b, i) => {
      b.className = `${i < s.i || s.over ? 'been' : i === s.i ? 'now' : ''}${s.level === 1 || (s.way && !s.way.includes(i)) ? ' off' : ''}`.trim();
      if (i === s.i && !s.over) b.setAttribute('aria-current', 'step');
      else b.removeAttribute?.('aria-current');
      if (i !== s.i) b.firstChild.style.scale = '';
    });
    [...this.chapters.children].forEach((b, i) => {
      b.className = i < s.i || s.over ? 'been' : i === s.i ? 'now' : '';
      if (i === s.i && !s.over) b.setAttribute('aria-current', 'step');
      else b.removeAttribute?.('aria-current');
    });
    const title = s.titles?.[s.i] || '';
    this.put(this.where.children[1], [s.over ? 'All steps' : s.level === 1 ? 'The whole' : s.way ? `${s.way.indexOf(s.i) + 1} of ${s.way.length}` : `${s.i + 1} of ${s.n}${s.more ? '…' : ''}`]);
    this.where.title = s.over ? 'All steps' : `Step ${s.i + 1} of ${s.n}${title ? `: ${title}` : ''}`;
    this.where.setAttribute('aria-label', `${this.where.title}. Show all steps`);
    const name = s.over ? 'again' : s.playing ? 'pause' : 'play', label = { again: 'Once more', pause: 'Pause', play: s.rested ? `Go on with: ${LEVELS[s.level]}` : 'Go on' }[name];
    if (this.toggle.name !== name || this.toggle.title !== label) {
      this.toggle.name = name;
      this.put(this.toggle, [sign(name)]);
      this.toggle.className = `key ${name} main`;
      this.toggle.title = label;
      this.toggle.setAttribute('aria-label', label);
    }
    this.next.disabled = s.i >= s.n - 1 && !s.more && (s.live === false || !!s.end); // after the last one comes the end
    this.trail(s.path || [], s.title);
    this.pace.children[0].textContent = `${String(s.speed || 1)}×`;
    this.pace.className = `pace${(s.speed || 1) === 1 ? '' : ' on'}`;
    this.pace.title = 'How fast it is told (+ and -)';
    this.pace.setAttribute('aria-label', `Speed: ${s.speed || 1}. Change it`);
    this.tryIt.hidden = !s.lab || !!s.end; // the end has one of its own
    const tries = s.lab && !s.end ? ' tries' : '';
    this.chips.className = `chips${tries}`;
    this.rest.className = `sheet rest rim${tries}`;
    this.chips.hidden = this.pace.hidden = s.live === false;
    // The ending, over the place of the words.
    const over = !!s.end;
    if (over) (this.finale ||= new Finale({ root: this.end, make, sign, button, act: this.act })).show(s.end);
    if (over) this.aside.hidden = true;
    if (this.end.hidden === over) {
      this.end.hidden = !over;
      this.told.hidden = over || !!s.aside;
      this.open(null);
    }
    this.settle();
    cancelAnimationFrame(this.frame);
    this.here = null;
    this.tick();
  }

  /** In the place of the words: a question to guess at before the next picture, or what follows without a part of this one. */
  besides(s, was) {
    const { act } = this;
    if (JSON.stringify(s) === JSON.stringify(was) && this.aside.hidden === !s) return;
    this.aside.hidden = !s;
    this.told.hidden = !!s || !!this.now.end;
    if (!s) return this.aside.replaceChildren();
    const guess = s.kind === 'guess', inside = this.aside.contains?.(document.activeElement);
    this.aside.className = `aside ${s.kind}`;
    this.aside.setAttribute('role', 'group');
    this.aside.setAttribute('aria-label', guess ? 'What do you think?' : `Without ${s.name}`);
    this.aside.replaceChildren(
      make('p', {}, ...(guess ? [make('small', { textContent: 'What do you think?' }), s.q] : [make('small', { textContent: `Without ${s.name}` }), s.text])),
      make('div', { className: 'does' }, ...(guess
        ? [...s.options.map((words, i) => { const b = button(`pick${s.got === i ? ' got' : ''}`, () => act('guess', i), { words, ...(s.got === i ? { name: 'check' } : {}) }); b.disabled = s.got !== undefined; return b; }), button('pick quiet', () => act('next'), { words: 'Just show me' })]
        : [button('pick', () => act('whole'), { name: 'again', words: 'Put it back' }), button('pick quiet', () => act('lack', s.name), { words: 'Tell me more' })])));
    if (inside) this.aside.querySelector('button')?.focus({ preventScroll: true });
  }

  /** Along the beads any moment can be had: held and pulled, the words and the picture go with the pointer. */
  pull() {
    this.beads.addEventListener('pointerdown', (e) => {
      if (e.button || !this.now || this.now.live === false) return;
      let moved = false, next = null;
      const x0 = e.clientX, at = (x) => {
        const all = [...this.beads.children].map((b) => b.getBoundingClientRect()), i = Math.max(0, all.findLastIndex((r) => x >= r.left - 3)), r = all[i];
        return r && { i, k: Number(Math.max(0, Math.min(1, (x - r.left) / r.width)).toFixed(3)) };
      };
      const move = (m) => {
        if (!moved && Math.abs(m.clientX - x0) < 4) return;
        if (!moved) (moved = true), this.beads.setPointerCapture(e.pointerId), this.beads.classList.add('pulled');
        if (next === null) requestAnimationFrame(() => { const to = next; next = null; if (to) this.act('scrub', to); });
        next = at(m.clientX);
      };
      const end = () => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', end);
        this.beads.classList.remove('pulled');
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', end);
    });
  }
  /** To the next thing that comes, or the one before. */
  moment(by) {
    const s = this.now, n = s.text.length || 1, here = Math.round(((s.at || 0) / Math.max(1, s.ms)) * n), all = [0, ...(s.marks || []).map((m) => m.to), n], to = by > 0 ? all.find((x) => x > here + 1) : all.findLast((x) => x < here - 1);
    this.act('scrub', to === undefined ? { i: Math.max(0, Math.min(s.n - 1, s.i + by)), k: by > 0 ? 0 : 1 } : { i: s.i, k: to / n });
  }

  /** The scenes, as beads to press and as chapters to read. */
  list(s) {
    this.beads.replaceChildren(...Array.from({ length: s.n }, (_, i) => {
      const b = make('button', { type: 'button', title: `${i + 1}. ${s.titles?.[i] || ''}`, tabIndex: -1 }, make('i'));
      b.setAttribute('aria-label', `Step ${i + 1}${s.titles?.[i] ? ': ' + s.titles[i] : ''}`);
      b.addEventListener('click', () => this.act('go', i));
      return b;
    }));
    this.chapters.replaceChildren(...Array.from({ length: s.n }, (_, i) => {
      const b = make('button', { type: 'button' }, make('b', { textContent: String(i + 1) }), make('span', { textContent: s.titles?.[i] || `Step ${i + 1}` }));
      b.addEventListener('click', () => (this.open(null), this.act('go', i)));
      return b;
    }));
  }

  /** "Heart › Valves": each one above is a way back. */
  trail(path, title = '') {
    const said = [...path, title].join('\n');
    if (this.path.said === said) return;
    this.path.said = said;
    this.path.hidden = !path.length;
    this.path.replaceChildren(...path.flatMap((t, i) => {
      const b = button('crumb', () => this.act('home', i), { words: t, label: `Back to ${t}`, ...(i ? {} : { name: 'back' }) });
      return i ? [make('i', { textContent: '›' }), b] : [b];
    }), ...(path.length ? [make('i', { textContent: '›' }), make('em', { textContent: title })] : []));
  }

  /** @returns whether the key was one of these */
  keys(e) {
    const s = this.now;
    if (!s || e.ctrlKey || e.metaKey || e.altKey || e.target?.matches?.('input, textarea')) return false;
    const on = e.target?.closest?.('button'), k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (on && (k === ' ' || k === 'Enter')) return false;
    const sheet = [this.chapters, this.rest].find((x) => !x.hidden);
    if (sheet && ['ArrowDown', 'ArrowUp', 'Escape'].includes(k)) {
      const all = [...sheet.children].filter((b) => b.offsetHeight);
      if (k === 'Escape') this.open(null), (sheet === this.chapters ? this.where : this.others).focus();
      else all[(all.indexOf(document.activeElement) + (k === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus();
      return true;
    }
    if (s.end && this.finale?.keys(k)) return true;
    const does = { ' ': () => this.press(), ',': () => this.moment(-1), '.': () => this.moment(1), ArrowRight: () => this.act('next'), ArrowLeft: () => this.act('back'), Home: () => this.act('start') };
    if (s.live !== false) Object.assign(does, { '+': () => this.act('faster'), '=': () => this.act('faster'), '-': () => this.act('slower') }, Object.fromEntries(MORE.map(([name, , letter]) => [letter.toLowerCase(), () => this.want(name)])), ...LEVELS.map((_, i) => ({ [i + 1]: () => (s.aside?.kind === 'guess' ? s.aside.options[i] && this.act('guess', i) : this.act('level', i + 1)) })));
    does[k]?.();
    return !!does[k];
  }

  hide() {
    cancelAnimationFrame(this.frame);
    this.now = null;
    this.open(null);
    this.end.hidden = this.aside.hidden = true;
    this.told.hidden = false;
    this.light([]);
  }

  tick() {
    const s = this.now;
    if (!s) return;
    const at = s.playing && !s.hold ? performance.now() - this.from : s.at || 0, k = s.over ? 1 : Math.max(0, Math.min(1, at / Math.max(1, s.ms))), letter = k * s.text.length;
    const here = this.words.findLast((w) => letter > w.at);
    // The line that is spoken stays in sight. It is looked at once for each word, not in every frame.
    const next = here !== this.here;
    if (next) for (const w of this.words) w.className = letter > w.at ? 'heard' : '';
    this.here = here;
    if (next && here && this.said.scrollHeight > this.said.clientHeight + 4) {
      const line = parseFloat(getComputedStyle(this.said).lineHeight) || 26; // whole lines, the spoken one in the middle
      this.said.scrollTop = Math.max(0, (Math.round(here.offsetTop / line) - 1) * line);
    }
    const bead = this.beads.children[s.i]?.firstChild;
    if (bead) bead.style.scale = `${s.over ? 1 : k} 1`;
    // What is still to come has its entrance as its name is spoken. Who stops or goes on by hand sees all of it.
    if (s.scrub) this.seek(letter + LEAD, s.scrub);
    else this.reach(s.playing && k < 1 ? (s.hold ? 0 : letter + LEAD) : Infinity);
    this.terms.classList?.toggle('late', !!s.guessed && s.playing && k < 0.6);
    // A part lights up a little before its name is heard, and stays so until the next one. While it
    // is stopped they look for themselves, or pull a handle: then nothing is faint.
    const about = (!s.playing && !s.scrub) || k <= 0 || k >= 1 ? null : s.marks?.findLast((m) => letter + 5 >= m.from);
    this.light(about && letter < about.to + 46 ? about.ids : []);
    if (s.playing && !s.hold && k < 1) this.frame = requestAnimationFrame(() => this.tick());
  }
}
