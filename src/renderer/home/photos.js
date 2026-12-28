// Your photos: found by what is on them, when and where they were taken, and who is on them if they want that. The twelve
// that fit best hang on a wall, the best in front. Which ones those are is decided in main/photos; here they are shown.
import { ICONS } from '../icons.js';
import { beside, hang } from './photos-wall.js';

if (!document.querySelector('link[href="home/photos.css"]')) {
  await new Promise((done) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', onload: done, onerror: done });
    link.setAttribute('href', 'home/photos.css');
    document.head.append(link);
  });
}
const num = (n) => Number(n || 0).toLocaleString('en-US'), many = (n, one = 'photo') => `${num(n)} ${one}${n === 1 ? '' : 's'}`;
const mb = (n) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${num(Math.round(n / 1e6))} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
/** The time in the file is that of the clock in the camera, so it is read as it stands there. */
const date = (at, how = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(at).toLocaleDateString([], { ...how, timeZone: 'UTC' });
const NEXT = ['M9.5 5.5 16 12l-6.5 6.5'], LAST = ['M14.500 5.500 8 12l6.500 6.500'], CLOSE = ['M6.500 6.500l11 11M17.500 6.500l-11 11'];
const LIKE = ['M4.500 8.500h9v9h-9z', 'M8 5.500h11v11'];

export async function mount(el, { call, on, ui, go, detail }) {
  const { h, button, icon } = ui, sign = (name) => icon(...ICONS[name]);
  const pics = new Map(), sharp = new Map(); // small ones and large ones that have been fetched, by number
  let state = null, wall = null, gone = false, picked = new Set(), drawn = 0, light = null, stop = null;

  const attempt = async (fn, b) => {
    try {
      const said = await (b ? ui.busy(b, fn) : fn());
      return said ?? true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };
  const press = (text, fn, kind) => {
    const b = button(text, () => attempt(fn, b), kind);
    return b;
  };

  // --- pictures: asked for in one go, whatever wants them within the same moment
  let want = new Map();
  const picture = (id) => pics.get(id) || new Promise((resolve) => {
    if (!want.size) setTimeout(async () => {
      const now = want;
      want = new Map();
      const got = new Map(await call('pictures', [...now.keys()]).catch(() => []));
      for (const [i, all] of now) {
        if (got.get(i)) pics.set(i, got.get(i));
        all.forEach((f) => f(got.get(i) || ''));
      }
    });
    want.set(id, [...(want.get(id) || []), resolve]);
  });
  async function large(id, most) {
    const step = Math.ceil(most / 400) * 400, key = `${id}:${step}`;
    if (!sharp.has(key)) {
      if (sharp.size > 60) sharp.delete(sharp.keys().next().value);
      sharp.set(key, call('large', { id, most: step }).catch(() => ''));
    }
    return sharp.get(key);
  }
  /** One photo: the small one at once, the sharp one over it when it is shown larger than the small one is. */
  function shot(p, { wide = 0, alt = '' } = {}) {
    const box = h('span', { class: 'ph-pic' }), dots = wide * Math.min(2, devicePixelRatio || 1);
    const put = (src, kind) => {
      if (!src || gone) return;
      const img = h('img', { alt, draggable: 'false', class: kind });
      img.src = src;
      return (img.decode?.() || Promise.resolve()).then(() => {
        if (kind === 'small' && box.querySelector('.sharp')) return;
        box.append(img);
        if (box.children.length > 1) setTimeout(() => [...box.children].slice(0, -1).forEach((x) => x.remove()), 320); // once the new one has come in over it
      }, () => {});
    };
    const have = pics.get(p.id);
    if (have) put(have, 'small now');
    else Promise.resolve(picture(p.id)).then((src) => put(src, 'small'));
    if (dots > 460) large(p.id, dots).then((src) => put(src, 'sharp'));
    return box;
  }
  const said = (p) => [p.place, date(p.taken, p.sure ? undefined : { month: 'short', year: 'numeric' })].filter(Boolean).join(' · ');

  // --- the page and its parts -----------------------------------------------------------------------------
  const search = h('input', { class: 'input', type: 'search', maxlength: '300', 'aria-label': 'What are you looking for?', placeholder: 'A dog on the beach, last summer', onkeydown: (e) => e.key === 'Enter' && find() });
  const start = button('Find', () => find(), 'main'), bar = h('div', { class: 'bar ph-ask' }, search, start);
  const find = (words = search.value) => {
    search.value = words;
    return attempt(() => call('search', words), start);
  };
  const strip = h('div', { class: 'ph-state' }), chips = h('div', { class: 'ph-chips' }), title = h('div', { class: 'ph-title' }), room = h('div', { class: 'ph-room' });
  const under = h('div', {}), tray = h('div', { class: 'ph-tray', role: 'group', 'aria-label': 'Chosen photos' }), albums = h('div', {}), people = h('div', {}), more = h('div', {}), intro = h('div', {});
  tray.hidden = true;
  const body = h('div', { class: 'ph' }, bar, strip, intro, h('section', { class: 'ph-wall', 'aria-label': 'The photos that fit' }, title, chips, room, under), albums, people, more);
  el.append(ui.head('Your photos', 'Say what’s on them, where or when. I look for them on this PC, and nowhere else.'), body, tray);

  // --- how far he is -----------------------------------------------------------------------------------------
  const bars = ui.meter('Going through your photos');
  let stripWas = '';
  function drawState() {
    const s = state.status, n = s.numbers;
    bar.hidden = !(s.on && s.has && n?.ready);
    const working = ['looking', 'seeing', 'faces'].includes(s.doing), rest = n?.waiting || 0;
    if (!s.on || !s.has || s.doing === 'loading' || s.doing === 'unpacking') return strip.replaceChildren(), (stripWas = ''), void (strip.hidden = true);
    const words = s.doing === 'looking' ? (s.total ? `Looking for photos, ${num(s.done)} of ${num(s.total)} so far` : 'Looking for photos')
      : s.doing === 'faces' ? `Looking for faces, ${num(s.done)} of ${num(s.total)}`
        : s.doing === 'seeing' ? `Going through your photos, ${num(n ? n.ready : s.done)} of ${num(n ? n.photos : s.total)}`
          : rest ? `${num(n.ready)} of ${many(n.photos)} done` : n?.photos ? `I know ${n.photos > n.ready ? `${num(n.ready)} of your ${num(n.photos)} photos` : n.photos === 1 ? 'your one photo' : `all ${num(n.photos)} of your photos`}` : 'I haven’t looked for your photos yet';
    const why = working ? (s.hurried ? 'You can go on working. I stop when the battery is needed.' : 'I stop when you come back.')
      : !rest && !s.todo ? '' : s.held === 'battery' ? 'I go on when the PC is plugged in.' : 'I go on when you’ve been away for three minutes and the PC is plugged in.';
    if (!working && s.scanned && n && !n.photos) return strip.replaceChildren(), (stripWas = ''), void (strip.hidden = true); // the card below says it
    strip.hidden = false;
    const kind = [working, rest > 0 || s.todo, s.held === 'battery', s.hurried, s.doing].join();
    if (kind !== stripWas || !strip.firstChild) {
      stripWas = kind;
      const act = working ? press('Stop', () => call('go', false), 'quiet') : rest || s.todo ? press('Do it now', () => call('go', true)) : null;
      if (act && !working && s.held === 'battery') act.disabled = true;
      strip.replaceChildren(h('span', { class: 'ph-spot', 'aria-hidden': 'true' }), h('div', { class: 'grow' }, h('b', {}), h('small', {})), act || '', working ? bars : '');
    }
    strip.dataset.at = working ? 'work' : rest || s.todo ? 'wait' : 'done';
    strip.querySelector('b').textContent = words;
    strip.querySelector('small').textContent = why;
    if (working) bars.set(s.doing === 'seeing' && n?.photos ? n.ready / n.photos : s.total ? s.done / s.total : 0);
  }

  /** The page before there is anything to look through. */
  let introWas = '';
  function drawIntro() {
    const s = state.status, busy = s.doing === 'loading' || s.doing === 'unpacking', n = s.numbers, now = !!s.hurried && ['looking', 'seeing'].includes(s.doing);
    const kind = !s.on || !s.has ? `get ${busy} ${s.doing === 'unpacking'} ${s.issue}` : !n?.ready ? `none ${n?.photos || 0} ${!!s.scanned} ${now}` : '';
    if (kind === introWas) {
      if (busy) intro.querySelector('.fill')?.set(s.part), (intro.querySelector('.ph-far').textContent = s.doing === 'unpacking' ? 'Getting it ready on this PC' : `${Math.round((s.part || 0) * 100)} percent of ${s.size}`);
      return;
    }
    introWas = kind;
    if (!kind) return void intro.replaceChildren();
    const art = h('div', { class: 'ph-art', 'aria-hidden': 'true' }, ...Array.from({ length: 5 }, (_, i) => h('i', { class: `a${i}` })));
    if (kind.startsWith('get')) {
      const meter = ui.meter('The download', s.part || 0);
      return void intro.replaceChildren(h('section', { class: 'card ph-intro' }, art, h('h2', {}, 'Find a photo by what’s on it'),
        h('p', {}, 'Say “the kids on a swing, summer 2019”, and the twelve that fit best hang here.'),
        busy ? h('div', { class: 'ph-load' }, meter, h('div', {}, h('span', { class: 'ph-far', role: 'status' }, s.doing === 'unpacking' ? 'Getting it ready on this PC' : `${Math.round((s.part || 0) * 100)} percent of ${s.size}`), s.doing !== 'unpacking' && press('Cancel', () => call('cancel'), 'quiet')))
          : h('div', { class: 'ph-load' }, press(s.has ? 'Switch it on' : `Download, ${s.size}`, () => call('download', 'photos'), 'flow big'), s.issue && ui.note(s.issue, 'bad'))),
      ui.notes('', [
        [sign('shield'), 'It stays on this PC', 'Your photos aren’t sent anywhere. The download is the only thing that comes in.'],
        [sign('clock'), 'It works while you’re away', 'I go through your Pictures folders when nobody is at the PC and it’s plugged in.'],
        [sign('bin'), 'It’s gone in one press', 'Switch it off, and everything I noted about your photos is deleted. The photos stay.'],
      ]));
    }
    const some = n?.photos > 0;
    intro.replaceChildren(h('section', { class: 'card ph-intro' }, art, h('h2', {}, now ? 'The first ones hang here soon' : some ? 'I still have to look at them' : s.scanned ? 'No photos here yet' : 'I still have to look for them'),
      h('p', {}, now ? 'I look at one photo after the other. The search works with those that I’ve seen, and the others join them.' : some ? `There are ${many(n.photos)} in your folders. Leave the PC on and plugged in, and I go through them while you’re away.` : s.scanned ? 'I found none in the folders below. Add the folder where yours are.' : 'Leave the PC on and plugged in, and I go through your Pictures folders while you’re away.'),
      !some && s.scanned > 0 && press('Add a folder', () => call('addFolder'), 'main')));
  }

  // --- the wall -----------------------------------------------------------------------------------------------------
  let tiles = [], boxes = [], hung = 0, focusAt = 0;
  function place() {
    if (!wall || wall.groups || !room.isConnected) return;
    const width = room.clientWidth;
    if (!width) return;
    const got = hang(wall.photos, width, { high: Math.min(500, Math.max(300, innerHeight * 0.5)) });
    ({ boxes } = got);
    hung = width;
    tiles.forEach((t, i) => {
      const b = boxes[i];
      if (b) for (const [k, v] of [['left', b.x], ['top', b.y], ['width', b.w], ['height', b.h]]) t.style.setProperty(k, `${Math.round(v * 100) / 100}px`);
    });
    room.style.setProperty('height', `${Math.ceil(got.height)}px`);
  }
  const roving = (to, focus = true) => {
    focusAt = Math.max(0, Math.min(tiles.length - 1, to));
    tiles.forEach((t, i) => t.querySelectorAll('button').forEach((b) => (b.tabIndex = i === focusAt ? 0 : -1)));
    if (focus) tiles[focusAt]?.querySelector('.ph-open').focus();
  };
  function tile(p, i, b) {
    const words = said(p), open = h('button', { class: 'ph-open', 'aria-label': `Photo ${i + 1}: ${[p.place, p.sure ? date(p.taken, { day: 'numeric', month: 'long', year: 'numeric' }) : '', p.name].filter(Boolean).join(', ')}${p.more ? `, and ${p.more} nearly the same` : ''}`, onclick: () => look(i) }, shot(p, { wide: b.w }));
    const pick = h('button', { class: 'ph-pick', role: 'checkbox', 'aria-checked': String(picked.has(p.id)), 'aria-label': `Choose photo ${i + 1}`, title: 'Choose', onclick: () => choose(p.id) }, sign('check'));
    return h('div', { class: `ph-tile${i ? '' : ' first'}${picked.has(p.id) ? ' chosen' : ''}`, role: 'listitem', 'data-id': String(p.id) }, open, h('span', { class: 'ph-nth', 'aria-hidden': 'true' }, String(i + 1)), pick,
      h('span', { class: 'ph-say', 'aria-hidden': 'true' }, words), p.more > 0 && h('span', { class: 'ph-alike', 'aria-hidden': 'true' }, `+${p.more} alike`));
  }
  function choose(id, yes = !picked.has(id)) {
    yes ? picked.add(id) : picked.delete(id);
    const t = tiles.find((x) => x.dataset.id === String(id));
    t?.classList.toggle('chosen', yes);
    t?.querySelector('.ph-pick').setAttribute('aria-checked', String(yes));
    call('pick', [...picked]).catch(() => {});
    drawTray();
  }
  function drawTray() {
    const n = picked.size;
    body.classList.toggle('choosing', n > 0);
    if (!n) return void (tray.hidden = true);
    const was = tray.hidden;
    tray.hidden = false;
    tray.replaceChildren(h('b', { role: 'status' }, `${many(n)} chosen`), ui.acts({ quiet: [button('None', () => { for (const id of [...picked]) choose(id, false); }, 'quiet'), press('Recycle Bin', () => away([...picked]))], main: button('Make an album', () => albumOf([...picked]), 'main') }));
    if (was) ui.arrive(tray, { y: 14 });
  }

  function drawWall(grown = false) {
    const s = state.status, ready = s.on && s.has && s.numbers?.ready;
    title.parentElement.hidden = !ready;
    if (!ready || !wall) return void (title.replaceChildren(), chips.replaceChildren(), room.replaceChildren(), under.replaceChildren(), (tiles = []));
    const w = wall, fresh = w.id !== drawn;
    if (fresh) (picked = new Set()), drawTray();
    title.replaceChildren(...[w.back && h('button', { class: 'icon-btn', title: 'Back to what was here before', 'aria-label': 'Back to what was here before', onclick: () => attempt(() => call('back')) }, icon(...LAST)),
      h('div', { class: 'grow' }, h('h2', { class: 'ph-name' }, w.title), h('p', { role: 'status' }, w.plain ? `The last ones of ${num(w.all)}. What are you looking for?` : w.line)),
      !w.groups && w.photos.length > 0 && ui.acts({ quiet: [w.all > 1 && press('Nearly the same?', async () => { const said = await call('same'); if (typeof said === 'string' && !wall.groups) ui.toast(said); }, 'quiet')], other: button('Make an album', () => albumOf()) })].filter(Boolean));
    drawChips(w);
    room.className = `ph-room${w.groups ? ' ph-groups' : ''}`;
    if (w.groups) return void drawGroups(w), void (drawn = w.id);
    if (!w.photos.length) {
      tiles = [];
      room.style.removeProperty('height');
      room.replaceChildren(h('div', { class: 'card' }, ui.empty(w.line.split(/(?<=[.!?]) /)[0].replace(/\.$/, ''), w.chips.length ? 'Take something out of it, or look for something else.' : 'Try other words, or leave something out.', { mark: sign('photos') })));
      under.replaceChildren();
      drawn = w.id;
      return;
    }
    if (fresh || !grown || !tiles.length) {
      const had = new Map(fresh ? [] : tiles.map((t) => [t.dataset.id, t]));
      boxes = hang(w.photos, room.clientWidth || 900, { high: Math.min(500, Math.max(300, innerHeight * 0.5)) }).boxes;
      const held = room.contains(document.activeElement);
      tiles = w.photos.map((p, i) => had.get(String(p.id)) || tile(p, i, boxes[i]));
      room.replaceChildren(...tiles);
      place();
      roving(fresh ? 0 : focusAt, held);
      if (fresh) tiles.forEach((t, i) => ui.arrive(t, { y: 10, scale: 0.985, delay: i * 18 }));
    } else {
      boxes = hang(w.photos, room.clientWidth || 900, { high: Math.min(500, Math.max(300, innerHeight * 0.5)) }).boxes;
      const add = w.photos.slice(tiles.length).map((p, i) => tile(p, tiles.length + i, boxes[tiles.length + i]));
      const at = tiles.length;
      tiles.push(...add);
      room.append(...add);
      place();
      roving(at);
      add.forEach((t, i) => ui.arrive(t, { y: 10, delay: i * 18 }));
    }
    room.setAttribute('role', 'list');
    under.replaceChildren(w.more ? h('div', { class: 'ph-more' }, press('Show twelve more', () => call('more'))) : '');
    drawn = w.id;
  }
  function drawChips(w) {
    if (w.groups) return void chips.replaceChildren();
    const has = new Set(w.chips.map((c) => c.key)), ideas = state.ideas || { countries: [], years: [] };
    const set = w.chips.map((c) => h('button', { class: 'ph-chip on', 'aria-label': `Take out: ${c.name}`, title: 'Take it out', onclick: () => attempt(() => call('without', c.key)) }, h('span', {}, c.name), icon(...CLOSE)));
    const names = new Set([w.title, ...w.chips.map((c) => c.name)]), offer = [!has.has('people') && !w.named && !/ people$/.test(w.title) && ['Without people', 'without people'],
      ...(has.has('where') || names.has(ideas.countries[0]) ? [] : ideas.countries.slice(0, 1).map((c) => [`Only ${c}`, `only from ${c}`])),
      ...(has.has('when') ? [] : ideas.years.slice(0, 1).map((y) => [`Only ${y}`, `only from ${y}`]))].filter((o) => o && !names.has(o[0].slice(5)));
    const box = h('input', { class: 'input', type: 'text', maxlength: '200', 'aria-label': 'Change what is shown', placeholder: 'Or say what to change', onkeydown: (e) => {
      if (e.key !== 'Enter' || !box.value.trim()) return;
      attempt(async () => { const said = await call('narrow', box.value); if (typeof said === 'string') ui.toast(said); });
    } });
    chips.replaceChildren(...set, ...offer.map(([name, words]) => h('button', { class: 'ph-chip', onclick: () => attempt(() => call('narrow', words)) }, name)), box);
  }

  // --- nearly the same ---------------------------------------------------------------------------------------------
  function drawGroups(w) {
    room.style.removeProperty('height');
    tiles = [];
    const by = new Map(w.photos.map((p) => [p.id, p])), going = w.groups.flatMap((g) => g.ids.filter((id) => !g.keep.includes(id))).map((id) => by.get(id));
    const held = document.activeElement?.dataset?.pick;
    room.removeAttribute('role');
    room.replaceChildren(...w.groups.map((g, i) => {
      const list = g.ids.map((id) => by.get(id)), size = Math.max(...list.map((p) => p.w * p.h));
      return h('section', { class: 'card ph-group', role: 'group', 'aria-label': `Group ${i + 1}: ${list.length} photos` }, h('div', { class: 'ph-pair' }, ...list.map((p) => {
        const keep = g.keep.includes(p.id), alone = keep && g.keep.length === 1;
        const b = h('button', { class: `ph-one${keep ? ' keep' : ''}`, 'aria-pressed': String(keep), 'data-pick': String(p.id), 'aria-label': `${keep ? 'Kept' : 'Goes to the Recycle Bin'}: ${p.name}`, title: alone ? 'One of each group stays' : keep ? 'Let it go' : 'Keep it',
          onclick: () => (alone ? ui.toast('One of each group stays. Pick another one to keep first.') : attempt(() => call('keep', { group: i, id: p.id }))) }, shot(p, { wide: 300 }), h('span', { class: 'ph-mark' }, sign(keep ? 'check' : 'bin'), keep ? 'Stays' : 'Goes'));
        b.style.setProperty('--shape', String(Math.min(2, Math.max(0.6, p.w / p.h || 1.33))));
        return h('div', {}, b, h('small', {}, [p.w * p.h < size * 0.9 ? 'Smaller' : '', `${num(p.w)} × ${num(p.h)}`, mb(p.size)].filter(Boolean).join(' · ')), h('small', { class: 'ph-file', title: p.path }, `${p.folder} / ${p.name}`));
      })));
    }));
    const bytes = going.reduce((n, p) => n + p.size, 0);
    under.replaceChildren(h('div', { class: 'ph-foot' }, h('p', {}, going.length ? `${many(going.length)} would go. That frees ${mb(bytes)} once the Recycle Bin is empty.` : 'All of them stay.'),
      going.length ? press(`Put ${num(going.length)} in the Recycle Bin`, () => away(going.map((p) => p.id)), 'main') : ''));
    if (held) room.querySelector(`[data-pick="${held}"]`)?.focus();
  }
  /** Shows what goes, and goes on after a yes. */
  const away = (ids) => new Promise((done) => {
    const some = ids.slice(0, 8);
    ui.dialog({
      title: ids.length === 1 ? 'Put this photo in the Recycle Bin?' : `Put these ${num(ids.length)} photos in the Recycle Bin?`, text: `You can get ${ids.length === 1 ? 'it' : 'them'} back from there.`,
      body: h('div', { class: 'ph-going' }, ...some.map((id) => shot({ id })), ids.length > some.length && h('span', {}, `+${num(ids.length - some.length)}`)),
      acts: (close) => ui.acts({ other: button(ids.length === 1 ? 'Keep it' : 'Keep them', () => close(false)), main: button('Put in the Recycle Bin', () => close(true), 'danger') }),
      onclose: async (yes) => {
        if (yes) {
          const said = await attempt(() => call('bin', ids));
          if (said) light?.close(), ids.forEach((id) => picked.delete(id)), drawTray(), typeof said === 'string' && ui.toast(said);
        }
        done();
      },
    });
  });

  // --- one photo, large ------------------------------------------------------------------------------------------------
  function look(i) {
    if (light) return light.to(i);
    const back = document.activeElement, stage = h('div', { class: 'ph-stage' }), place = h('b', {}), facts = h('small', {}), which = h('span', { class: 'ph-which', role: 'status' }), acts = h('div', { class: 'acts' });
    const step = (by) => light.to(light.at + by), last = h('button', { class: 'ph-turn', 'aria-label': 'The photo before', onclick: () => step(-1) }, icon(...LAST)), next = h('button', { class: 'ph-turn after', 'aria-label': 'The next photo', onclick: () => step(1) }, icon(...NEXT));
    const box = h('dialog', { class: 'ph-light', 'aria-label': 'One photo' }, stage, last, next, h('button', { class: 'ph-turn shut', 'aria-label': 'Close', onclick: () => light.close() }, icon(...CLOSE)), h('footer', {}, h('div', { class: 'grow' }, place, facts), which, acts));
    light = {
      at: -1,
      close() {
        if (light?.box !== box) return;
        light = null;
        call('focus', 0).catch(() => {});
        box.close();
        box.remove();
        (tiles[focusAt]?.querySelector('.ph-open') || (back?.isConnected ? back : null))?.focus({ preventScroll: true });
      },
      to(n) {
        const p = wall?.photos[n];
        if (!p) return;
        light.at = n;
        light.id = p.id;
        call('focus', p.id).catch(() => {});
        if (tiles.length) roving(n, false);
        const pic = shot(p, { wide: Math.max(innerWidth, 900) });
        pic.style.setProperty('--shape', String(p.w / p.h || 1.33));
        stage.replaceChildren(pic);
        ui.arrive(pic, { y: 0, scale: 0.985 });
        place.textContent = p.place || p.name;
        facts.textContent = [p.sure ? date(p.taken, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : `Saved ${date(p.taken)}`, p.place && p.name, `${num(p.w)} × ${num(p.h)}`, mb(p.size), p.folder].filter(Boolean).join(' · ');
        which.textContent = `${n + 1} of ${wall.photos.length}`;
        last.disabled = !n;
        next.disabled = n >= wall.photos.length - 1;
        const who = wall.who;
        acts.replaceChildren(...[press('Open', () => call('open', p.id), 'quiet'), press('Show in folder', () => call('reveal', p.id), 'quiet'), who?.name && press(`Not ${who.name}`, async () => { state.people = await call('notThem', { photo: p.id, id: who.id }); light?.close(); drawPeople(); }, 'quiet'),
          press('Recycle Bin', () => away([p.id]), 'quiet'), press('More like this one', async () => { await call('like', p.id); light?.close(); }, 'main')].filter(Boolean));
      },
      box,
    };
    box.addEventListener('cancel', (e) => (e.preventDefault(), light?.close()));
    box.addEventListener('click', (e) => (e.target === box || e.target === stage) && light?.close());
    box.addEventListener('keydown', (e) => {
      const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (by) e.preventDefault(), step(by);
    });
    document.body.append(box);
    box.showModal();
    light.to(i);
    next.focus();
  }
  room.addEventListener('keydown', (e) => {
    if (!tiles.length || !tiles.includes(e.target.closest('.ph-tile')) || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === ' ' && e.target.classList.contains('ph-open')) return e.preventDefault(), choose(Number(tiles[focusAt].dataset.id));
    if (!/^(?:Arrow(?:Left|Right|Up|Down)|Home|End)$/.test(e.key)) return;
    e.preventDefault();
    roving(beside(boxes, focusAt, e.key));
  });
  room.addEventListener('focusin', (e) => { const i = tiles.indexOf(e.target.closest('.ph-tile')); if (i >= 0 && i !== focusAt) roving(i, false); });

  // --- albums ---------------------------------------------------------------------------------------------------------------
  async function albumOf(ids = null) {
    const n = ids ? ids.length : wall.takes || wall.photos.length, box = ui.input({ maxlength: '60', value: ids ? '' : await call('albumName').catch(() => ''), placeholder: 'Our summer', 'aria-label': 'Name of the album', onkeydown: (e) => e.key === 'Enter' && make() });
    const b = button('Make the album', () => make(), 'main');
    const make = async () => {
      const got = await attempt(() => call('album', { name: box.value, ids }), b);
      if (!got) return;
      shut();
      for (const id of [...picked]) choose(id, false);
      ui.toast(got.answer, got.album && ['Open it', () => attempt(() => call('openAlbum', got.album))]);
    };
    const shut = ui.dialog({ title: `Make an album of ${n === 1 ? 'this photo' : `these ${num(n)} photos`}`, text: 'The album is a folder in your Pictures with copies in it. Your photos stay where they are.', body: ui.field ? ui.field('Name', box) : box, first: box, acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: b }) });
    box.select();
  }
  function drawAlbums() {
    const list = state.albums || [];
    albums.replaceChildren(...(list.length ? [ui.group('Albums I made', ...list.map((a) => ui.row({ mark: sign('folder'), title: a.name, sub: many(a.n), acts: [press('Open', () => call('openAlbum', a.name))] })))] : []));
  }

  // --- people -----------------------------------------------------------------------------------------------------------------
  function drawPeople() {
    const s = state.status;
    if (!s.on || !s.has) return void people.replaceChildren();
    const loading = s.what === 'faces' && ['loading', 'unpacking'].includes(s.doing);
    if (!s.faces || !s.facesHas) {
      const act = loading ? press('Cancel', () => (call('cancel'), call('faces', false))) : button(s.facesHas ? 'Switch it on' : `Download, ${s.facesSize}`, askFaces);
      if (!s.able) act.disabled = true;
      return void people.replaceChildren(ui.group('People', ui.row({ mark: sign('people'), title: 'Group photos by face', sub: !s.able ? 'This PC can’t encrypt the names, so this stays off.' : loading ? `Downloading, ${Math.round((s.part || 0) * 100)} percent of ${s.facesSize}.` : 'Off. Switched on, I put faces that look alike together, and you say who they are.', acts: [act] })));
    }
    const all = state.people || [], named = all.filter((g) => g.name), others = all.filter((g) => !g.name && g.n > 1).slice(0, 12);
    const face = (g) => {
      const pic = h('span', { class: 'ph-face' }, ui.letter(g.name || '?'));
      call('cover', g.id).then((src) => src && pic.replaceChildren(h('img', { src, alt: '' })), () => {});
      return h('button', { class: 'ph-who', 'aria-label': `${g.name || 'Somebody without a name'}, ${many(g.n)}`, onclick: () => (g.name ? attempt(() => call('person', g.id)) : nameIt(g)) }, pic, h('b', {}, g.name || 'Who’s this?'), h('small', {}, many(g.n)));
    };
    people.replaceChildren(ui.section('People', { text: all.length ? 'Faces that look alike. Say who they are, and you can ask for them by name.' : 'I group the faces while you’re away.', act: ui.sure('Delete all groups', 'All groups and names go. The photos stay.', 'Delete', async () => { await attempt(() => call('clearFaces')); }) },
      named.length + others.length > 0 && h('div', { class: 'ph-people' }, ...[...named, ...others].map(face)),
      s.unread && ui.note('I can’t read the face groups on this PC any more. Delete them, and I start again.', 'bad'), ui.note('Names and faces are kept encrypted on this PC.', 'safe')));
  }
  const askFaces = () => {
    const s = state.status;
    const shut = ui.dialog({ title: 'Group photos by face?', text: 'I measure the faces in your photos and put those that look alike together. That happens on this PC, is kept encrypted, and you can delete it in one press. It’s fair to ask the people in your photos.',
      acts: (close) => ui.acts({ other: button('Not now', () => close()), main: button(s.facesHas ? 'Switch it on' : `Download, ${s.facesSize}`, () => { close(); attempt(() => call('download', 'faces')); }, 'main') }) });
    return shut;
  };
  function nameIt(g) {
    const box = ui.input({ maxlength: '60', value: g.name, placeholder: 'A first name is enough', 'aria-label': 'Name', onkeydown: (e) => e.key === 'Enter' && keep() });
    const keep = async () => {
      const got = await attempt(() => call('name', { id: g.id, name: box.value }), b);
      if (got) (state.people = got), shut(), drawPeople();
    }, b = button('Save', () => keep(), 'main');
    const pic = h('span', { class: 'ph-face big' }, ui.letter('?'));
    call('cover', g.id).then((src) => src && pic.replaceChildren(h('img', { src, alt: '' })), () => {});
    const shut = ui.dialog({ title: 'Who’s this?', text: `On ${many(g.n)}. Give two groups the same name, and they become one.`, body: h('div', { class: 'ph-naming' }, pic, box), first: box, acts: (close) => ui.acts({ quiet: button('Show the photos', () => (close(), attempt(() => call('person', g.id))), 'quiet'), other: button('Cancel', () => close()), main: b }) });
  }

  // --- folders, and the way out -------------------------------------------------------------------------------------------------
  let foldOpen = false;
  function drawMore() {
    const s = state.status, n = s.numbers || {};
    if (!s.on || !s.has) return void more.replaceChildren(...(s.kept || s.has ? [ui.group('', gone1())] : []));
    const odd = [n.cloud > 0 && ui.row({ mark: sign('cloud'), title: `${many(n.cloud)} only in the cloud`, sub: 'I don’t download them. Keep them on this PC in OneDrive, and I look at them too.' }),
      n.format > 0 && ui.row({ mark: sign('warn'), title: `${many(n.format)} from an iPhone that Windows can’t open yet`, sub: 'The free “HEIF Image Extensions” from the Microsoft Store let it.', acts: [press('Get it', () => call('store')), press('Try again', () => call('again'))] }),
      n.failed > 0 && ui.row({ mark: sign('warn'), title: `${many(n.failed)} I couldn’t open`, sub: `${n.failed === 1 ? 'It' : 'They'} may be damaged. The others aren’t affected.`, acts: [press('Try again', () => call('again'))] })].filter(Boolean);
    const folders = s.folders.map((f) => ui.switchRow({ mark: sign('folder'), title: f.name, sub: `${f.dir}${f.on && f.n ? ` · ${many(f.n)}` : ''}`, on: f.on, change: (yes) => call('folder', { dir: f.dir, how: yes ? 'on' : 'off' }), acts: f.own ? [press('Remove', () => call('folder', { dir: f.dir, how: 'drop' }), 'quiet')] : [] }));
    const box = ui.fold('Folders and what I keep', ui.group('', ...folders, ui.row({ mark: sign('plus'), title: 'Another folder', sub: 'A drive or a folder with photos in it.', acts: [press('Add', () => call('addFolder'))] })), odd.length > 0 && ui.group('', ...odd),
      ui.group('', ui.row({ mark: sign('pause'), title: 'Switch it off', sub: 'What I noted about your photos goes. The download stays for another time.', acts: [ui.sure('Switch off', 'Previews, dates, places and face groups are deleted. Your photos stay.', 'Switch off', async () => { await attempt(() => call('off')); })] }), gone1()), ui.note('For each photo I keep a small preview, its date and place, and numbers that say what is on it. It stays on this PC.', 'safe'));
    for (const x of [...box.children]) if (x === false) x.remove();
    box.open = foldOpen || (odd.length > 0 && !n.ready) || (!n.photos && s.scanned > 0);
    box.addEventListener('toggle', () => (foldOpen = box.open));
    more.replaceChildren(box);
  }
  const gone1 = () => ui.row({ mark: sign('bin'), title: 'Delete all of it', sub: 'Previews, dates, places, face groups and the download. Your photos stay.', acts: [ui.sure('Delete all of it', 'Everything I know about your photos goes, and photo search is off.', 'Delete', async () => { const said = await attempt(() => call('clear')); if (typeof said === 'string') ui.toast(said); })] });

  // --- together --------------------------------------------------------------------------------------------------------------------
  let moreWas = '', peopleWas = '';
  function draw() {
    drawState();
    drawIntro();
    const s = state.status, sig = JSON.stringify([s.on, s.has, s.folders, s.numbers?.cloud, s.numbers?.format, s.numbers?.failed, s.kept, s.doing === '' && s.scanned]);
    if (sig !== moreWas && !more.querySelector('.sure .btn + .btn')) (moreWas = sig), drawMore();
    const who = JSON.stringify([s.on, s.has, s.faces, s.facesHas, s.what === 'faces' && [s.doing, Math.round((s.part || 0) * 50)], state.people, s.unread]);
    if (who !== peopleWas) (peopleWas = who), drawPeople();
  }
  const refresh = async () => {
    const got = await call('view').catch(() => null);
    if (!got || gone) return;
    const had = wall?.id;
    state = got;
    wall = got.wall;
    draw();
    drawAlbums();
    if (wall?.id !== had) drawWall();
  };
  on((d) => {
    if (gone || !state) return;
    if (d.status) {
      const was = state.status, ready = (s) => !!(s.on && s.has && s.numbers?.ready);
      state.status = d.status;
      draw();
      if (ready(was) !== ready(d.status) || d.fresh || (was.doing === 'faces' && d.status.doing !== 'faces')) refresh();
    }
    if (d.albums) (state.albums = d.albums), drawAlbums();
    if ('busy' in d) room.classList.toggle('waiting', d.busy);
    if ('wall' in d) {
      room.classList.remove('waiting');
      const same = wall && d.wall && wall.id === d.wall.id;
      wall = d.wall;
      if (!same || !wall?.photos.some((p) => p.id === light?.id)) light?.close();
      drawWall(!!d.grown);
      if (!same && wall && !d.grown && el.getBoundingClientRect().top < -200) body.scrollIntoView({ block: 'start' });
    }
    if (d.focus && wall) { const i = wall.photos.findIndex((p) => p.id === d.focus); if (i >= 0) look(i); }
    if (d.people) people.scrollIntoView({ block: 'start', behavior: ui.calm() ? 'auto' : 'smooth' });
  });

  const id = await call('enter');
  state = await call('view');
  wall = state.wall;
  draw();
  drawAlbums();
  drawWall();
  const watch = new ResizeObserver(() => room.clientWidth !== hung && place());
  watch.observe(room);
  requestAnimationFrame(place); // the page has its width only once it hangs in the window
  stop = () => {
    if (gone) return;
    gone = true;
    watch.disconnect();
    light?.close();
    window.removeEventListener('pagehide', stop);
    call('leave', id).catch(() => {});
  };
  window.addEventListener('pagehide', stop);
  return stop;
}
