// The handles with which one changes something in a picture: a slider with its number, a switch, or a few words to choose from.
// The same in Discover and in explanations. Needs knobs.css and the colours of theme.css.
const clamp = (x, n) => Math.max(x.min, Math.min(x.max, n));
/** The nearest number that the handle can stand at. */
export const nearest = (x, n) => { const s = x.step || (x.max - x.min) / 200; return clamp(x, x.log ? Number(n.toPrecision(3)) : Number((Math.round((n - x.min) / s) * s + x.min).toFixed(8))); };

/**
 * @param h makes an element: h(tag, attributes, ...children)
 * @param x { id, name, say, min, max, step, log } or { options: [words] } or { on } for a switch
 * @param set called with the new number
 * @param words the number in words, with its unit
 * @returns {{ el, put(n) }} put shows a number that was set elsewhere
 */
export function knob(h, x, { set, words = String }) {
  let box, put, value = null;
  if (x.options) {
    box = h('div', { class: 'knob-choice', role: 'radiogroup', 'aria-label': x.name }, ...x.options.map((name, i) => h('button', { role: 'radio', onclick: () => set(i) }, name)));
    box.addEventListener('keydown', (e) => {
      const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...box.children], i = all.indexOf(document.activeElement);
      if (!by || i < 0) return;
      e.preventDefault();
      const to = all[(i + by + all.length) % all.length];
      to.focus();
      to.click();
    });
    put = (n) => [...box.children].forEach((b, i) => { b.setAttribute('aria-checked', String(i === n)); b.tabIndex = i === n ? 0 : -1; });
  } else if ('on' in x) {
    let now = false;
    box = h('button', { class: 'knob-switch', role: 'switch', 'aria-label': x.name, onclick: () => set(now ? 0 : 1) });
    put = (n) => { now = !!n; box.setAttribute('aria-checked', String(now)); };
  } else {
    const share = Math.log(x.max / x.min), pos = x.log ? (n) => (Math.log(n / x.min) / share) * 1000 : (n) => n, val = x.log ? (p) => nearest(x, x.min * Math.exp((share * p) / 1000)) : (p) => p;
    box = h('input', { type: 'range', class: 'knob-slide', 'aria-label': x.name, min: String(x.log ? 0 : x.min), max: String(x.log ? 1000 : x.max), step: String(x.log ? 1 : x.step), oninput: () => set(val(Number(box.value))) });
    value = h('output', {});
    put = (n) => {
      box.value = String(pos(n));
      value.textContent = words(n);
      box.setAttribute('aria-valuetext', value.textContent);
      box.style.setProperty('--at', `${((box.value - box.min) / (box.max - box.min)) * 100}%`);
    };
  }
  return { el: h('div', { class: `knob${value ? '' : ' flat'}`, title: x.say }, h('span', { 'aria-hidden': 'true' }, x.name), value, box), put };
}
