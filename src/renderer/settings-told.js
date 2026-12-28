// The line above the settings: what Bob has changed about himself because somebody told him to, and the way back.
// What was changed on the page itself is not in it, as whoever did that has just seen it.
import { ago, button, h, icon, toast } from './home/kit.js';
import { ICONS } from './icons.js';

const WEEK = 7 * 864e5; // older ones are in the history
const ask = (name, data) => bobApi.invoke('home:call', { page: 'self', name, data }).then((r) => (r?.ok ? r.value : Promise.reject(new Error(r?.message || 'That didn’t work. Please try again.'))));
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

const dot = (c) => {
  const el = h('i', { class: 'dot', 'aria-hidden': 'true' });
  el.style.background = c;
  return /^#[0-9a-f]{6}$/i.test(c || '') && el;
};
const value = (words, colour) => [dot(colour), words];

export function showTold(box) {
  let all = [], open = false;

  function what({ rows, more }) {
    if (rows.length > 1 || more) return [h('b', {}, list([...rows.slice(0, 3).map((r) => r.name), ...(rows.length + more > 3 ? [`${rows.length + more - 3} more`] : [])]))];
    const [r] = rows;
    return [h('b', {}, r.name), h('span', { class: 'told-went' }, h('span', { class: 'was' }, ...value(r.was, r.from)), h('span', { class: 'to', role: 'img', 'aria-label': 'now' }, icon(...ICONS.chevron)), h('span', { class: 'now' }, ...value(r.now, r.to)))];
  }
  const line = (c) => h('div', { class: 'line' },
    h('span', {}, h('span', { class: 'told-what' }, ...what(c)), h('small', {}, `${c.text ? `You said “${c.text}”` : 'Changed on my bar'}, ${ago(c.at).replace(/^(?=[JY])./, (l) => l.toLowerCase())}`)),
    button('Undo', async (e) => {
      const b = e.currentTarget, next = b.closest('.line').nextElementSibling;
      b.disabled = true;
      try {
        toast((await ask('undo', { id: c.id })).answer, ['Redo', () => ask('undo', { id: c.id, redo: true }).then((r) => toast(r.answer), (x) => toast(x.message))]);
        await fetch();
        (next?.isConnected ? next : box).querySelector('button')?.focus({ preventScroll: true }); // the keyboard stays where it was
      } catch (x) {
        toast(x.message);
        b.disabled = false;
      }
    }));

  function draw() {
    const [first, ...rest] = all;
    box.hidden = !first;
    if (!first) return box.replaceChildren();
    const more = rest.length ? h('button', { type: 'button', class: 'link', 'aria-expanded': String(open), onclick: () => {
      open = !open;
      draw();
      box.querySelector('.told-head .link')?.focus({ preventScroll: true });
    } }, open ? 'Show less' : `Show ${rest.length} more`) : null;
    box.replaceChildren(h('div', { class: 'told-head' }, icon(...ICONS.mic), h('span', {}, 'Changed by voice'), more), ...[first, ...(open ? rest : [])].map(line));
  }
  async function fetch() {
    // Without this line the page is whole all the same, so nobody has to hear that it could not be had.
    const got = await ask('changes').catch(() => null);
    all = (Array.isArray(got) ? got : []).filter((c) => !c.undone && c.now && Date.now() - c.at < WEEK);
    draw();
  }
  let due = null;
  document.addEventListener('told', () => (clearTimeout(due), (due = setTimeout(fetch, 60)))); // several can come at once
  document.addEventListener('settings', () => all.length && (clearTimeout(due), (due = setTimeout(fetch, 200)))); // set otherwise by hand since: there is nothing to take back any more
  return fetch();
}
