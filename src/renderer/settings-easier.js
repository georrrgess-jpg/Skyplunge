// "Accessibility" in the settings: what makes him easier to see, to read and to press. Every change shows at once, in this
// window and on his bar. settings.js puts it behind "Look". What each of them is stands in main/ease.js.
import { h, seg } from './home/kit.js';
import { ease } from './ease.js';

const PARTS = [
  ['See', [
    { k: 'textSize', t: 'Text size', find: 'bigger larger font zoom blind low vision sight read', min: 100, max: 200, step: 5 },
    { k: 'contrast', t: 'Contrast', find: 'high contrast colours blind low vision black white', of: { auto: ['As in Windows', 'I follow the contrast themes of Windows.'], high: ['High', 'Stronger words, and a line round everything you can press.'] } },
    { k: 'typeface', t: 'Typeface', find: 'font dyslexia letters read hyperlegible', of: { usual: ['Usual', 'The letters I always write in.'], easy: ['Easy to read', 'Wider apart, and l, I and 1 can’t be mixed up.'] } },
    { k: 'motion', t: 'Motion', find: 'animation reduce motion dizzy still vestibular', of: { auto: ['As in Windows', 'Less when Windows has its animation effects off.'], less: ['Less', 'Nothing slides, grows or bounces. Things fade in and out.'] } },
    { k: 'glass', t: 'Backgrounds', find: 'transparency glass see-through blur solid', of: { auto: ['As in Windows', 'Your desktop shines through my bar a little, if Windows allows it.'], solid: ['Solid', 'Nothing shines through.'] } },
  ]],
  ['Read and press', [
    { k: 'stay', t: 'How long messages stay', find: 'time timeout message disappear slow read', of: { 1: ['As usual', 'As long as it takes to read them.'], 2: ['Twice as long', 'For more time to read.'], 0: ['Until closed', 'Nothing goes away by itself.'] }, order: [1, 2, 0] },
    { k: 'roomy', t: 'Bigger buttons', find: 'targets tremor touch large buttons motor', help: 'More room for everything that can be pressed, and more space between.' },
    { k: 'readerSays', t: 'What your screen reader hears', find: 'blind narrator nvda jaws screen reader announce', of: { all: ['Everything', 'All I do, step by step.'], answers: ['Answers', 'My answers and questions, not every step.'], questions: ['Questions', 'Only what needs an answer. Best when I speak myself.'] } },
  ]],
];

/** @param how { get(): the settings, set(patch) } @returns { el, show } */
export function easier({ get, set }) {
  const shows = [];

  function row({ k, t, find, of, order, help, min, max, step }) {
    const small = h('small', { id: `${k}Help` }, help || ''), words = h('span', {}, t, small);
    if (of) {
      const box = seg(t, (order || Object.keys(of)).map((v) => [v, of[v][0]]), get()[k], (v) => set({ [k]: v }));
      box.id = k;
      shows.push((s) => {
        [...box.children].forEach((b, i) => { const on = (order || Object.keys(of))[i] === s[k]; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
        small.textContent = of[s[k]]?.[1] || '';
      });
      return h('div', { class: 'line', 'data-find': find }, words, box);
    }
    if (!min) {
      const box = h('input', { type: 'checkbox', class: 'switch', id: k, onchange: () => set({ [k]: box.checked }) });
      shows.push((s) => (box.checked = !!s[k]));
      return h('label', { class: 'line', for: k, 'data-find': find }, words, box);
    }
    // While it is drawn the row says what it will be; the window grows once it is let go, or it would run away from under the mouse.
    const box = h('input', { type: 'range', id: k, min, max, step, oninput: () => (small.textContent = `${box.value} percent`), onchange: () => set({ [k]: Number(box.value) }) });
    shows.push((s) => {
      const percent = s[k] || Math.round(ease().factor * 100);
      if (document.activeElement !== box) box.value = percent;
      box.setAttribute('aria-valuetext', `${percent} percent`);
      small.textContent = s[k] ? `${percent} percent, in all my windows.` : `As in Windows: ${percent} percent.`;
    });
    return h('label', { class: 'line', for: k, 'data-find': find }, words, h('span', { class: 'range' }, h('i', { class: 's' }, 'A'), box, h('i', { class: 'l' }, 'A')));
  }

  const el = h('section', { id: 's-easier', 'data-find': 'accessibility easier disabled' },
    h('h2', {}, 'Accessibility'), h('p', { class: 'lead' }, 'Easier to see, to read and to press. Every change shows at once, here and on my bar.'),
    ...PARTS.flatMap(([title, rows]) => [h('h3', {}, title), h('div', { class: 'card', role: 'group', 'aria-label': title }, ...rows.map(row))]));
  return { el, show: (s = get()) => shows.forEach((fn) => fn(s)) };
}
