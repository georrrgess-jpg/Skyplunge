// "At your mouse" in the settings: the ring that opens around the pointer, whose places are arranged here by dragging, and
// "Ask Bob" in the right-click menu. settings.js puts it behind "Accessibility". What the places do stands in
// main/ring/places.js; this page only draws what main/parts/ring.js tells.
import { button, h, icon, seg, sure, toast } from './home/kit.js';
import { ICONS, svg } from './icons.js';
import { PLACES, spot, step } from './ring-turn.js';
import { FAR, OUT, drawPlaces, fill } from './ring-shape.js';

const KEYED = { Control: 'Ctrl', Super: 'Win' };
const pretty = (k) => k.split('+').map((x) => KEYED[x] || x).join(' + ');
const FAR_ENOUGH = 5; // pixels that make a drag out of a press
const times = (n) => (n === 1 ? 'once' : `${n} times`);
const SIGNS = { text: 'text', picture: 'camera', file: 'page', link: 'link', date: 'calendar', address: 'place', phone: 'call', amount: 'money', table: 'table', colour: 'brush', window: 'window', empty: 'whole' };

/** @param section where it goes  @param how { set(patch), get(): the settings, ask(name, data): the main process } @returns { show } */
export function atMouse(section, { get, set, ask }) {
  let s = null, side = null, kind = 'text', picked = null, waits = false;
  const live = h('p', { class: 'only-read', role: 'status' });
  const say = (text) => (live.textContent = text);

  // --- on, off, and what holds it ------------------------------------------------------------------------
  const $ = (id) => section.querySelector(`#${id}`);
  const on = $('ring'), signs = $('ringSigns'), menu = $('askMenu'), key = $('ringKey'), sides = $('ringButton');
  const helpOf = (e) => e.closest('.line').querySelector('small'), keyHelp = helpOf(key), buttonHelp = helpOf(sides), menuHelp = helpOf(menu), menuSaid = (text) => (menuHelp.textContent = text);
  for (const box of [on, signs]) box.onchange = async () => ((await set({ [box.id]: box.checked })), load());
  menu.onchange = async () => ((await set({ askMenu: menu.checked })), menuSaid('One moment…'), take(await ask('menu').catch(() => null)));
  key.onclick = () => ((waits = true), drawKey());
  function drawKey(bad = '') {
    key.textContent = waits ? 'Press the new keys' : s?.key ? pretty(s.key) : 'Set keys';
    key.classList.toggle('takes', waits);
    if (!waits) key.setAttribute('aria-label', s?.key ? `Change the keys, now ${pretty(s.key)}` : 'Set the keys');
    else key.removeAttribute('aria-label');
    keyHelp.textContent = bad || (waits ? 'Hold Ctrl, Alt, Shift or Win and press another key. Esc leaves it, Delete takes the keys away.' : s?.refused ? 'Another program uses these keys, so they do nothing. Choose others.' : 'Hold them, move towards a place, let go. Tap them, and the ring stays open.');
    keyHelp.classList.toggle('bad', !!bad || (!waits && !!s?.refused));
  }
  key.addEventListener('blur', () => waits && ((waits = false), drawKey()));
  key.addEventListener('keydown', async (e) => {
    if (!waits || (e.key === 'Tab' && !e.ctrlKey && !e.altKey)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') return (waits = false), drawKey();
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
    const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean), none = !mods.length && /^(?:Delete|Backspace)$/.test(e.key);
    if (!none && (!mods.length || (mods.length === 1 && mods[0] === 'Shift' && e.key.length === 1))) return drawKey('Hold Ctrl, Alt or Win as well, so that it doesn’t get in the way when you type.');
    const name = e.code === 'Space' ? 'Space' : /^Key[A-Z]$|^Digit\d$/.test(e.code) ? e.code.replace(/^Key|^Digit/, '') : e.key.replace(/^Arrow/, '');
    waits = false;
    try { take(await ask('setKey', { keys: none ? '' : [...mods, name].join('+') })); } catch (err) { drawKey(plain(err)); }
  });

  // --- the places ------------------------------------------------------------------------------------------
  const wheel = h('div', { class: 'sixfold sr-ring', role: 'group', 'aria-label': 'The six places' }), shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  shape.setAttribute('class', 'shape');
  shape.setAttribute('viewBox', '-170 -170 340 340');
  shape.setAttribute('aria-hidden', 'true');
  const { parts, buttons } = drawPlaces(shape), hubName = h('b', {});
  wheel.append(shape, h('div', { class: 'hub', 'aria-hidden': 'true' }, hubName), ...buttons);
  const kinds = h('div', { class: 'sr-kinds', role: 'tablist', 'aria-label': 'What you point at', 'aria-orientation': 'vertical' }), spare = h('div', { class: 'sr-spare' }), told = h('p', { class: 'sr-told' }), foot = h('div', { class: 'sr-foot' }), used = h('p', { class: 'sr-used' }), wipe = h('div', { class: 'sr-foot' });
  const now = () => s.kinds.find((k) => k.id === kind);
  const placed = (id) => now().places.findIndex((p) => p.id === id);
  const plain = (e) => String(e.message || e).replace(/^.*Error: /, '');

  function light(i, how = 'on') {
    parts.forEach((g, n) => g.classList.toggle(how, n === i));
    buttons.forEach((b, n) => b.classList.toggle(how, n === i));
  }
  function pick(id) {
    picked = id;
    const i = id ? placed(id) : -1;
    light(i);
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
    for (const b of spare.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.id === id);
    const it = id && [...now().places, ...now().spare].find((p) => p.id === id);
    tell(it);
    if (it) say(`${it.t} picked up. Choose a place for it.`);
  }
  function tell(it) {
    const { idle } = now();
    told.textContent = it ? `${it.long}. Now choose the place for it.` : idle.length ? `You never use ${idle.map((id) => `“${now().places.find((p) => p.id === id).t}”`).join(' or ')} here. Nothing moves by itself, but you can put something else there.` : now().spare.length ? 'Drag a place to where you want it, or one of these onto the ring.' : 'Drag a place to where you want it.';
  }
  async function put(id, to) {
    const it = [...now().places, ...now().spare].find((p) => p.id === id), same = placed(id) === to;
    pick(null);
    if (same) return;
    try {
      take(await ask('put', { kind, id, to }));
      say(`${it.t} is ${s.where[to]} now.`);
    } catch (e) { toast(plain(e)); }
  }
  const press = (id, i) => (picked ? (i >= 0 ? put(picked, i) : pick(picked === id ? null : id)) : pick(id));

  buttons.forEach((b, i) => {
    b.addEventListener('focus', () => parts[i].classList.toggle('here', b.matches(':focus-visible')));
    b.addEventListener('blur', () => parts[i].classList.remove('here'));
    b.addEventListener('click', () => moved || press(now().places[i].id, i));
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && picked) return e.preventDefault(), e.stopPropagation(), pick(null), say('Left as it was.');
      const to = step(i, e.key);
      if (!/^(?:Arrow|Home|End)/.test(e.key)) return;
      e.preventDefault();
      buttons[to].focus();
    });
    b.addEventListener('pointerdown', (e) => drag(e, b, now().places[i].id));
  });

  // Dragging: a copy goes along under the pointer, and the place that it would go to lights up.
  let moved = false;
  function drag(e, from, id) {
    if (e.button !== 0) return;
    moved = false;
    const start = { x: e.clientX, y: e.clientY };
    let ghost = null, over = -1;
    const move = (m) => {
      if (!ghost) {
        if (Math.hypot(m.clientX - start.x, m.clientY - start.y) < FAR_ENOUGH) return;
        moved = true;
        const it = [...now().places, ...now().spare].find((p) => p.id === id);
        pick(null);
        ghost = h('div', { class: 'sr-ghost', 'aria-hidden': 'true' }, icon(...ICONS[it.icon]), it.t);
        document.body.append(ghost);
        from.classList.add('sr-gone');
      }
      ghost.style.translate = `${m.clientX}px ${m.clientY}px`;
      const r = wheel.getBoundingClientRect(), k = r.width / 340, x = (m.clientX - r.x) / k - 170, y = (m.clientY - r.y) / k - 170, far = Math.hypot(x, y);
      over = far > OUT + 14 || far < 40 ? -1 : buttons.map((_, i) => ({ i, d: Math.hypot(spot(i, FAR).x - x, spot(i, FAR).y - y) })).sort((a, b) => a.d - b.d)[0].i;
      light(over);
    };
    const end = (up) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      if (!ghost) return;
      ghost.remove();
      from.classList.remove('sr-gone');
      light(-1);
      if (over >= 0 && up.type === 'pointerup') put(id, over);
      setTimeout(() => (moved = false)); // the click that comes after it is not one
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  }

  function draw() {
    const k = now();
    kinds.replaceChildren(...s.kinds.map((x) => h('button', { type: 'button', role: 'tab', id: `sr-${x.id}`, 'aria-selected': String(x.id === kind), 'aria-controls': 'sr-panel', tabindex: x.id === kind ? 0 : -1, title: x.about, onclick: () => choose(x.id) }, icon(...ICONS[SIGNS[x.id]]), h('span', {}, x.name), x.own && h('i', { class: 'sr-own', role: 'img', 'aria-label': 'changed by you' }))));
    hubName.textContent = k.name;
    k.places.forEach((p, i) => {
      const b = buttons[i];
      b.className = 'place';
      fill(b, { ...p, price: p.used ? `${p.used} ×` : p.price });
      b.setAttribute('aria-label', `${s.where[i][0].toUpperCase()}${s.where[i].slice(1)}: ${p.t}. ${p.long}${p.price ? `. Costs ${p.price}` : ''}. Used ${times(p.used)}`);
      b.title = `${p.long}${p.price ? `, ${p.price}` : ''}`;
    });
    spare.replaceChildren(...(k.spare.length ? [h('h4', {}, 'Not in the ring'), ...k.spare.map((p) => {
      const b = h('button', { type: 'button', class: 'sr-chip', 'data-id': p.id, title: p.long, 'aria-label': `${p.t}. ${p.long}`, onclick: () => moved || press(p.id, -1) }, icon(...ICONS[p.icon]), p.t);
      b.addEventListener('pointerdown', (e) => drag(e, b, p.id));
      b.addEventListener('keydown', (e) => e.key === 'Escape' && picked && (e.preventDefault(), e.stopPropagation(), pick(null)));
      return b;
    })] : []));
    foot.replaceChildren(...[button('Try it here', () => ask('try'), 'quiet'), k.own && button('As it was at first', async () => (take(await ask('usual', { kind })), say(`${k.name} is as it was at first.`)), 'quiet')].filter(Boolean));
    used.textContent = s.total ? `You’ve opened the ring ${times(s.total)}${k.opened ? `, ${k.opened === s.total ? 'always' : times(k.opened)} for this` : ''}. I count on this PC which places you use, and nothing else.` : 'Here you’ll see which places you use. I count that on this PC, and nothing else.';
    wipe.replaceChildren(...(s.total ? [sure('Delete the counts', 'Delete them all?', 'Delete', async () => (take(await ask('forget')), say('The counts are gone.')), { kind: 'quiet' })] : []));
    pick(null);
  }
  function choose(id, focus = false) {
    kind = id;
    draw();
    if (focus) kinds.querySelector(`#sr-${id}`).focus();
  }
  kinds.addEventListener('keydown', (e) => {
    const list = s.kinds.map((k) => k.id), i = list.indexOf(kind), to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    choose(list[(to + list.length) % list.length], true);
  });

  const edit = h('div', { class: 'card sr-edit', 'data-find': 'ring places arrange drag radial pie marking menu' },
    h('h3', {}, 'What stands in it'),
    h('div', { class: 'sr-all' }, kinds, h('div', { class: 'sr-panel', id: 'sr-panel', role: 'tabpanel', 'aria-label': 'The places' }, wheel, h('div', { class: 'sr-side' }, told, spare, foot))),
    h('div', { class: 'sr-count' }, used, wipe));
  section.querySelector('.card').after(edit);
  section.append(live);

  function take(next) {
    if (!next?.kinds) return;
    s = next;
    on.checked = s.on;
    signs.checked = s.signs;
    menu.checked = get().askMenu !== false;
    menuSaid(s.menu?.says || 'For files and folders, with up to four things that fit them.');
    drawKey();
    buttonHelp.textContent = s.buttonTrouble || (s.button ? 'While it’s chosen it no longer goes back or forward in your programs. Games keep it.' : 'Most mice have two at the thumb. The one you choose does only this then.');
    sides.closest('.line').hidden = !s.canButton;
    if (side !== s.button) { // only when it is another one, or whoever goes through them with the arrow keys would lose their place
      side = s.button;
      sides.replaceChildren(seg('Side button', [['', 'None'], ['back', 'Back'], ['forward', 'Forward']], side, async (v) => { side = v; try { take(await ask('setButton', { button: v })); } catch (e) { toast(plain(e)); } }));
    }
    draw();
  }
  let asked = '';
  const load = () => ask('state').then(take, () => {});
  /** The settings as they are now. Only what is drawn from more than them is asked for. */
  function show(v = get()) {
    on.checked = v.ring !== false;
    signs.checked = !!v.ringSigns;
    menu.checked = v.askMenu !== false;
    const mine = JSON.stringify([v.ring, v.ringKey, v.ringButton, v.ringSets, v.ringSigns, v.askMenu]);
    if (mine === asked) return;
    asked = mine;
    load();
  }
  // The counts have gone on since this page was drawn.
  new IntersectionObserver(([e]) => e.isIntersecting && load()).observe(edit);
  return { show };
}
