// How an explanation ends, under its last picture: what to keep, a question that can be answered here or aloud, and what
// to do next. What is right is decided elsewhere; it comes only when an answer has been given.
const LETTERS = 'ABCD';
const HEADS = { right: ['check', 'Right'], wrong: ['close', 'Not quite'], almost: ['check', 'A part of it'], unsure: ['ask', 'Compare it yourself'], shown: ['ask', 'The answer'] };

export class Finale {
  constructor({ root, make, sign, button, act }) {
    Object.assign(this, { root, make, sign, button, act });
    this.now = null;
    this.points = make('ol', { className: 'points' });
    this.quiz = make('div', { className: 'check' });
    this.after = make('div', { className: 'after' });
    root.replaceChildren(make('div', { className: 'halves' }, make('section', { className: 'keep' }, make('h3', { textContent: 'What to keep' }), this.points, this.after), this.quiz));
  }

  /** @param s { points: [{ of, text, i }], ask: { q, options } or null, n, k, right, got: { state, chosen, right, answer, why } or null, can: { quiz, guide, practise, print } } */
  show(s) {
    const { make, act, button } = this, had = JSON.stringify([s.points, s.can]), was = this.now;
    this.now = s;
    this.root.className = `finale${s.ask ? '' : ' alone'}`;
    if (this.had !== had) {
      this.had = had;
      this.points.replaceChildren(...s.points.map((p) => {
        const words = [make('b', { textContent: p.of }), make('span', { textContent: p.text })];
        if (!Number.isInteger(p.i)) return make('li', {}, make('p', {}, ...words));
        const b = make('button', { type: 'button', title: 'See it again' }, ...words);
        b.addEventListener('click', () => act('go', p.i));
        return make('li', {}, b);
      }));
      this.after.replaceChildren(...[
        s.can.try && button('step', () => act('try'), { name: 'hand', words: 'Try it yourself' }),
        s.can.quiz && button('step', () => act('quiz'), { name: 'cards', words: 'Quiz me on this' }),
        s.can.guide && button('step', () => act('guide'), { name: 'guide', words: 'Save as study guide' }),
        s.can.practise && button('step', () => act('practise'), { name: 'practise', words: 'Practise' }),
        s.can.print && button('step', () => act('ways'), { name: 'print', words: 'Print or save' }),
        button('step quiet', () => act('sheet', 0), { words: 'See the picture' }),
      ].filter(Boolean));
    }
    const same = was && JSON.stringify([was.ask, was.got, was.k]) === JSON.stringify([s.ask, s.got, s.k]);
    if (same) return;
    const inside = this.quiz.contains?.(document.activeElement);
    this.quiz.hidden = !s.ask;
    if (s.ask) this.quiz.replaceChildren(...this.question(s));
    if (inside) (this.quiz.querySelector('.go') || this.quiz.querySelector('button:not(:disabled)') || this.quiz.querySelector('.verdict'))?.focus({ preventScroll: true });
    if (s.got) this.quiz.querySelector?.('.verdict')?.scrollIntoView?.({ block: 'nearest' });
  }

  question({ ask, got, n, k, right }) {
    const { make, act, button, sign } = this, out = [];
    out.push(make('h3', {}, make('span', { textContent: 'Check yourself' }), ...(n > 1 ? [make('small', { textContent: `${k + 1} of ${n}` })] : [])), make('p', { className: 'q', textContent: ask.q }));
    if (ask.options.length) {
      const box = make('div', { className: 'answers' });
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', 'Answers');
      box.append(...ask.options.map((words, i) => {
        const state = !got ? '' : i === got.right ? 'right' : i === got.chosen ? 'wrong' : 'other';
        const b = make('button', { type: 'button', className: `answer ${state}`.trim(), disabled: !!got }, make('i', {}, ...(state === 'right' ? [sign('check')] : state === 'wrong' ? [sign('close')] : [LETTERS[i]])), make('span', { textContent: words }));
        if (state) b.setAttribute('aria-label', `${words}${{ right: ', the right one', wrong: ', your answer', other: '' }[state]}`);
        b.addEventListener('click', () => act('answer', i));
        return b;
      }));
      out.push(box);
    } else if (!got) out.push(make('p', { className: 'aloud', textContent: 'Say it in your own words, or look when you have it.' }));
    if (!got) {
      out.push(make('div', { className: 'verdict' }, ...(ask.options.length ? [] : [button('go', () => act('skip'), { words: 'Show the answer' })])));
      return out;
    }
    const [name, words] = HEADS[got.state] || HEADS.shown, open = !ask.options.length;
    const text = [open || got.state === 'shown' ? got.answer.replace(/^\p{Ll}/u, (c) => c.toUpperCase()).replace(/([^.!?…])$/, '$1.') : '', got.why].filter(Boolean).join(' ');
    const verdict = make('div', { className: `verdict ${got.state}` }, make('p', {}, sign(name), make('span', {}, make('b', { textContent: `${words}. ` }), text)));
    verdict.setAttribute('role', 'status');
    verdict.setAttribute('tabindex', '-1');
    if (['unsure', 'almost'].includes(got.state)) verdict.append(button('go', () => act('mine', 1), { words: 'I had it' }), button('go quiet', () => act('mine', 0), { words: 'Not yet' }));
    else if (k + 1 < n) verdict.append(button('go', () => act('another-ask'), { words: 'Next question' }));
    else if (n > 1) verdict.append(make('small', { textContent: `${right} of ${n} right` }));
    out.push(verdict);
    return out;
  }

  /** A to D, or 1 to 4. */
  keys(k) {
    const { ask, got } = this.now || {};
    if (!ask || got) return false;
    const i = /^[a-d]$/.test(k) ? 'abcd'.indexOf(k) : /^[1-4]$/.test(k) ? Number(k) - 1 : -1;
    if (i < 0 || i >= ask.options.length) return false;
    this.act('answer', i);
    return true;
  }
}
