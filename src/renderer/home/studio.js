// The page "Studio": what Bob makes inside other programs, such as a model, a beat or a poster. At the top one field for the
// wish; below it what is being made just now, with each version as it comes; then everything that was made, and the programs
// there are. Something that was made opens as a page of its own, with its versions side by side and how good each one was.
// Titles, notes and names of files come from outside and go in as text; pictures come from the main process as data.
import { ICONS } from '../icons.js';
import { cents, time } from './results.js';
import { player } from './studio-sound.js';

/** What kind of thing it is, by its sign. */
export const SIGNS = {
  model: ['M12 3.6l7.4 4.2v8.4L12 20.4l-7.400-4.200V7.800z', 'M4.600 7.800L12 12l7.400-4.200', 'M12 12v8.400'],
  sound: ['M9 17.500V6.200l9.500-2v11', 'M9 17.500a2.400 2.400 0 1 1-4.800 0 2.400 2.400 0 0 1 4.800 0z', 'M18.500 15.200a2.400 2.400 0 1 1-4.800 0 2.400 2.400 0 0 1 4.800 0z', 'M9 9.700l9.500-2'],
  film: ['M4.500 6.500h15v11h-15z', 'M8 6.500v11', 'M16 6.500v11', 'M4.500 10.200H8', 'M4.500 13.800H8', 'M16 10.200h3.500', 'M16 13.800h3.500'],
  picture: ['M4.500 5.500h15v13h-15z', 'M4.500 15.500l4.200-4.300 3.800 3.800 2.200-2.200 4.800 4.700', 'M15.500 10.300a1.300 1.300 0 1 0 0-2.600 1.300 1.300 0 0 0 0 2.600z'],
  slides: ['M4 5h16', 'M5.500 5v10.500h13V5', 'M12 15.500V18', 'M8.500 20.500L12 18l3.500 2.500', 'M9 12.500v-2', 'M12 12.500V8.500', 'M15 12.500V9.800'],
  circuit: ['M3.500 12h3l1.500-3.500 2.700 7 2.600-7 1.700 3.500h5.500', 'M3.500 12v.01', 'M20.500 12v.01'],
  code: ['M8.500 8L4.500 12l4 4', 'M15.500 8l4 4-4 4', 'M13.300 5.500l-2.600 13'],
  cards: ['M7.500 7.500h12v9h-12z', 'M4.500 14V5h11.500', 'M10.500 11h6', 'M10.500 13.500h3.500'],
  page: ['M7 4h7l4 4v12H7z', 'M14 4v4h4', 'M9.800 12.500h5.500', 'M9.800 15.500h5.500'],
  thing: ICONS.spark,
};
const STAGES = ['Idea', 'First version', 'Make it better', 'Into your documents'];
const SAYS = { working: 'Working', waiting: 'Waiting for a turn', after: 'Waiting for another job', paused: 'Paused', asking: 'Needs your answer', yours: 'Your turn', answer: 'Needs your answer', polite: 'Waiting' };
const LAMP = { working: 'lit', asking: 'ask', yours: 'ask', answer: 'ask' };
const PAUSE = ['M9 6.500v11', 'M15 6.500v11'], PLAY = ['M8.500 6l9 6-9 6z'], KEPT = ICONS.check;
const FEW = 24; // cards before “Show all”
const isPicture = (src) => typeof src === 'string' && /^data:image\/(?:png|jpeg);base64,/.test(src);
export const points = (n) => (n === null || n === undefined ? '' : Number.isInteger(n) ? String(n) : n.toFixed(1));
const tone = (n) => (n >= 8 ? 'good' : n >= 5 ? 'fair' : 'low');
const first = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const size = (n) => (n < 1024 ? `${n} bytes` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);

/** How good it is, as a word of its own: “8.5”. By ear it says of what. */
export const score = (h, n) => (n === null || n === undefined ? null : h('span', { class: `st-score ${tone(n)}`, role: 'img', 'aria-label': `Score ${points(n)} out of 10` }, points(n)));

export async function mount(el, { call, on, ui, go, ask, detail = () => {}, open: wanted }) {
  const { h, icon, head, button, note, busy, toast, ago } = ui;
  const tried = (fn) => async (...a) => {
    try { return await fn(...a); } catch (e) { if (!gone) toast(e.message); }
  };
  let gone = false, now = await call('view'), side = wanted === 'programs' ? 'programs' : 'made', shown = null, turn = Math.floor(Date.now() / 864e5), all = false, kind = '', words = '';
  const pictures = new Map(); // what has been fetched, so that a card drawn again does not blink
  const get = (what) => {
    const key = JSON.stringify(what);
    if (!pictures.has(key)) pictures.set(key, call('picture', what).catch(() => ''));
    if (pictures.size > 160) pictures.delete(pictures.keys().next().value);
    return pictures.get(key);
  };
  const seen = new IntersectionObserver((list) => {
    for (const { target, isIntersecting } of list) if (isIntersecting) seen.unobserve(target), target.fetchNow?.();
  }, { rootMargin: '300px' });
  /** A picture of something, with the sign of its kind for as long as there is none. @param what for the main process, or null */
  function photo(what, sign, alt = '') {
    const box = h('span', { class: 'st-photo' }, icon(...(SIGNS[sign] || SIGNS.thing)));
    if (!what) return box;
    box.fetchNow = async () => {
      const src = await get(what);
      if (gone || !isPicture(src)) return;
      const img = h('img', { alt, draggable: 'false' });
      img.src = src;
      await img.decode?.().catch(() => {});
      img.classList.toggle('tall', img.naturalHeight > img.naturalWidth); // its head says more than its middle
      box.replaceChildren(img);
      box.classList.add('has');
    };
    seen.observe(box);
    return box;
  }
  const pictureKey = (p, more = {}) => (p.pictured ? { id: p.id, v: `${p.version}:${p.at}`, ...more } : null);
  const small = (sign, title, onclick, more = '') => h('button', { class: `icon-btn ${more}`.trim(), title, 'aria-label': title, onclick }, icon(...sign));
  /** A field with its button: Enter sends, Shift and Enter begins a new line. */
  function speak({ label, placeholder, send, kind: tint = '', rows = 1, run, most = 1000 }) {
    const box = ui.area({ rows, maxlength: String(most), placeholder, 'aria-label': label, autocomplete: 'off' });
    const key = button(send, tried(async () => {
      if (key.getAttribute('aria-busy')) return;
      const text = box.value.trim();
      if (!text) return box.focus();
      const same = box.value;
      await busy(key, () => run(text));
      if (box.value === same) box.value = '';
    }), tint);
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (!e.repeat) key.click();
    });
    return { box, key, el: h('div', { class: 'st-speak' }, box, key) };
  }
  const take = (next) => {
    if (!next || gone) return;
    const { elsewhere, ...rest } = next;
    now = { ...now, ...rest };
    if (elsewhere) toast('That one isn’t for the Studio. I’m working on it in the Workshop.', ['Show me', () => go('crew')]);
    draw();
  };

  // --- the wish ------------------------------------------------------------------------------------
  let withTool = '';
  const begin = tried(async (text, tool = withTool, more = {}) => {
    const next = await call('begin', { text, tool, ...more });
    take(next);
    if (!next.elsewhere) work.scrollIntoView({ block: 'nearest', behavior: ui.calm() ? 'auto' : 'smooth' });
  });
  const wish = speak({ label: 'What shall I make?', placeholder: 'A low-poly fox on a tree stump, ready for the web', send: 'Make it', kind: 'flow', rows: 1, most: 2000, run: (text) => call('begin', { text, tool: withTool }).then(take) });
  const chooser = h('div', { class: 'st-with' }), ideas = h('div', { class: 'says' }), others = button('Other ideas', () => ((turn += 1), drawIdeas(true)), 'quiet');
  const desk = h('section', { class: 'st-ask', 'aria-label': 'What shall I make?' },
    h('h2', {}, 'What shall I make?'), wish.box, h('div', { class: 'st-ask-foot' }, chooser, wish.key), h('div', { class: 'st-ideas' }, h('header', {}, h('h3', {}, 'For example'), others), ideas));
  const here = () => now.tools.filter((t) => t.here);
  function drawChooser() {
    const list = here(), key = list.map((t) => t.key).join();
    if (chooser.dataset.of === key) return;
    chooser.dataset.of = key;
    if (!list.some((t) => t.key === withTool)) withTool = '';
    chooser.replaceChildren(...(list.length ? [h('span', {}, 'With'), ui.select('What to make it with', [['', 'Whatever fits best'], ...list.map((t) => [t.key, t.name])], withTool, (v) => (withTool = v))] : []));
  }
  /** One sentence each of three programs that are here, other ones every day. */
  function drawIdeas(asked = false) {
    const list = here().filter((t) => t.says.length), n = list.length, three = Array.from({ length: Math.min(3, Math.max(n, n ? 3 : 0)) }, (_, i) => {
      const at = turn * 3 + i, t = list[at % n];
      return { t, text: t.says[(turn + Math.floor((n < 3 ? i : 0) / n)) % t.says.length] };
    }).filter((x, i, a) => a.findIndex((y) => y.text === x.text) === i);
    const key = JSON.stringify(three.map((x) => x.text));
    others.hidden = n < 2;
    if (ideas.dataset.of === key) return;
    ideas.dataset.of = key;
    ideas.replaceChildren(...three.map(({ t, text }) => ui.say(icon(...SIGNS[t.kind]), text, (e) => (e.currentTarget.disabled ? null : begin(text, t.key)), t.name)));
    if (asked) ui.arrive(ideas, { y: 4 });
  }

  // --- what is being made ----------------------------------------------------------------------------
  const work = h('section', { class: 'group st-work', hidden: true, 'aria-label': 'What I’m making now' }), working = new Map();
  /** The card of one job. It stays the same element for as long as the job lasts, as somebody may be writing in it. */
  function workCard(id) {
    let job = null, picked = 0, drawnN = 0, drawnOf = {};
    const same = (part, value) => { const key = JSON.stringify(value); return drawnOf[part] === key || ((drawnOf[part] = key), false); };
    const glass = h('div', { class: 'st-glass' }), strip = h('div', { class: 'st-strip', role: 'group', 'aria-label': 'Versions so far' }), state = h('p', { class: 'st-state' }), title = h('h3', {}), step = h('p', { class: 'st-step', 'aria-live': 'polite' }), stages = h('div', {});
    const found = h('p', { class: 'st-found', hidden: true }), question = h('div', { class: 'st-question', role: 'group', hidden: true }), keys = h('div', { class: 'acts' });
    const change = speak({ label: 'What should be different?', placeholder: 'What should be different?', send: 'Tell me', run: async (text) => {
      await ask('crew', 'tell', { id, text });
      change.box.placeholder = 'Heard. It counts from the next step on.';
      ui.tell('Heard. It counts from the next step on.');
    } });
    const card = h('article', { class: 'st-job' }, h('div', { class: 'st-look' }, glass, strip), h('div', { class: 'st-about' }, h('div', { class: 'st-top' }, h('div', { class: 'grow' }, state, title)), stages, step, found, question, change.el, keys));
    async function showVersion(n) {
      if (drawnN === n) return;
      drawnN = n;
      const src = n ? await get({ job: id, n, size: 'large' }) : '';
      if (gone || drawnN !== n) return;
      if (!isPicture(src)) return glass.classList.contains('has') || glass.replaceChildren(h('span', { class: 'st-waits' }, icon(...SIGNS[job.kind] || SIGNS.thing), h('span', {}, 'The first version comes here')));
      const img = h('img', { alt: `Version ${n} of ${job.title}`.slice(0, 200) });
      img.src = src;
      await img.decode?.().catch(() => {});
      if (gone || drawnN !== n) return;
      glass.classList.add('has');
      glass.replaceChildren(img);
      ui.arrive(img, { y: 0 });
    }
    card.draw = (next) => {
      job = next;
      const withPicture = job.versions.filter((v) => v.pictured), last = withPicture.at(-1), best = job.versions.findLast?.((v) => v.score !== null);
      if (!same('state', [job.state, cents(job.usd || 0), Math.floor((Date.now() - job.at) / 60e3), job.toolName])) state.replaceChildren(h('i', { class: `lamp ${LAMP[job.state] || 'hollow'}` }), [SAYS[job.state] || 'Working', job.toolName, job.at && Date.now() - job.at > 60e3 && time(Date.now() - job.at), job.usd > 0 && cents(job.usd)].filter(Boolean).join('  ·  '));
      if (!same('title', job.title)) title.textContent = job.title, title.title = job.title;
      if (!same('stage', job.stage)) stages.replaceChildren(ui.steps(STAGES, { at: job.stage + 1, across: true }));
      if (!same('step', [job.step, job.question])) step.textContent = job.question ? '' : job.step || 'One moment';
      const wrong = best?.findings.slice(0, 3) || job.versions.at(-1)?.findings.slice(0, 3) || [];
      if (!same('found', [wrong, best?.score])) {
        found.hidden = !wrong.length;
        found.replaceChildren(h('b', {}, 'What I still want to better: '), wrong.join(', '));
      }
      if (!same('question', job.question)) {
        question.hidden = !job.question;
        if (job.question) {
          const reply = (yes) => tried(() => busy(answers, () => ask('crew', 'reply', { id: job.question.id, yes }))), answers = ui.acts({ other: button('No', reply(false)), main: button('Yes', reply(true), 'main') });
          question.replaceChildren(h('b', {}, job.question.text), answers);
        } else question.replaceChildren();
      }
      if (!same('strip', [withPicture.map((v) => [v.n, v.score]), picked])) {
        strip.hidden = withPicture.length < 2;
        strip.replaceChildren(...withPicture.map((v) => h('button', { 'aria-pressed': String((picked || last.n) === v.n), 'aria-label': `Version ${v.n}${v.score !== null ? `, score ${points(v.score)}` : ''}`, onclick: () => ((picked = v.n === last.n ? 0 : v.n), card.draw(job)) }, photo({ job: id, n: v.n }, job.kind), h('span', {}, v.score === null ? `${v.n}` : points(v.score)))));
      }
      if (!same('keys', job.state)) keys.replaceChildren(
        button('Stop', tried(() => ask('crew', 'drop', id)), 'quiet danger'),
        job.state === 'paused' ? button('Resume', tried(() => ask('crew', 'resume', id))) : button('Pause', tried(() => ask('crew', 'pause', id))));
      if (picked && !withPicture.some((v) => v.n === picked)) picked = 0;
      showVersion(picked || last?.n || 0);
    };
    return card;
  }
  function drawWork() {
    const { making } = now;
    work.hidden = !making.length;
    for (const [id, card] of working) if (!making.some((j) => j.id === id)) working.delete(id), card.remove();
    if (!work.firstChild) work.append(h('h2', {}, 'Being made now'));
    for (const j of making) {
      if (!working.has(j.id)) {
        const card = workCard(j.id);
        working.set(j.id, card);
        work.append(card);
        ui.arrive(card, { y: 8 });
      }
      working.get(j.id).draw(j);
    }
  }

  // --- what was made ---------------------------------------------------------------------------------
  const NAMES = { model: '3D', sound: 'Sound', film: 'Film', picture: 'Pictures', slides: 'Slides', circuit: 'Circuits', code: 'Code', cards: 'Cards', page: 'Documents', thing: 'Other' };
  const grid = h('div', { class: 'st-grid' }), shelf = h('div', {}), filters = h('div', { class: 'st-filters' });
  const card = (p) => {
    const of = [p.toolName, ago(p.at)].filter(Boolean).join('  ·  ');
    // The list makes each of its children an item of a list, so what is pressed stands inside of one.
    const b = h('button', { 'aria-label': `${p.title}. ${[p.toolName, ago(p.at), p.score !== null && `score ${points(p.score)} out of 10`, p.version > 1 && `version ${p.version}`].filter(Boolean).join(', ')}`, onclick: () => openOne(p.id) },
      photo(pictureKey(p), p.kind), h('span', { class: 'st-name' }, h('b', {}, p.title), h('small', {}, of)), score(h, p.score));
    return h('div', { class: 'st-card' }, b);
  };
  const search = h('input', { type: 'search', class: 'input', placeholder: 'Search', 'aria-label': 'Search what was made', oninput: () => ((words = search.value.trim().toLowerCase()), drawShelf()) });
  function drawShelf() {
    const { made } = now, kinds = [...new Set(made.map((p) => p.kind))];
    if (!kinds.includes(kind)) kind = '';
    if (!made.length) {
      if (shelf.dataset.of === 'none') return;
      shelf.dataset.of = 'none';
      return shelf.replaceChildren(ui.empty('Nothing made yet', 'Say above what you would like. It’s made out of sight while you go on, I look it over like a strict expert, and it lands here with all its versions.', { mark: icon(...ICONS.studio) }));
    }
    const some = made.length > 8;
    if (shelf.dataset.of !== `some${some}`) {
      shelf.dataset.of = `some${some}`;
      shelf.replaceChildren(...(some ? [h('div', { class: 'st-sift' }, filters, search)] : []), grid);
    }
    if (some && filters.dataset.of !== kinds.join() + kind) {
      filters.dataset.of = kinds.join() + kind;
      const held = filters.contains(document.activeElement);
      filters.replaceChildren(...(kinds.length > 1 ? [h('button', { class: 'st-chip', 'aria-pressed': String(!kind), onclick: () => ((kind = ''), drawShelf()) }, 'All'), ...kinds.map((k) => h('button', { class: 'st-chip', 'aria-pressed': String(kind === k), onclick: () => ((kind = kind === k ? '' : k), drawShelf()) }, NAMES[k] || NAMES.thing))] : []));
      if (held) filters.querySelector('[aria-pressed=true]')?.focus();
    }
    const hit = made.filter((p) => (!kind || p.kind === kind) && (!words || `${p.title} ${p.toolName} ${p.brief}`.toLowerCase().includes(words))), few = all || words || kind ? hit : hit.slice(0, FEW);
    ui.list(grid, few, (p) => p.id, card, () => h('p', { class: 'note' }, words ? `Nothing here is called “${words.slice(0, 60)}”.` : 'Nothing of this kind.'));
    let more = shelf.querySelector('.st-more');
    if (few.length === hit.length) more?.remove();
    else if (!more) shelf.append(h('div', { class: 'acts st-more' }, button(`Show all ${hit.length}`, () => ((all = true), drawShelf()))));
  }

  // --- the programs ------------------------------------------------------------------------------------
  const programs = h('div', {}), opened = new Set();
  function program(t) {
    const say = t.says.length > 0 && h('div', { class: 'says' }, ...t.says.map((text) => ui.say(icon(...SIGNS[t.kind]), text, () => begin(text, t.key))));
    const what = !t.needs ? 'Nothing to install' : t.here ? 'Found on this PC' : 'Not on this PC';
    const body = h('div', { class: 'st-tool-in' },
      t.here ? say : note(t.missing, 'tip'),
      t.here && t.needs && t.asks && ui.switchRow({ title: `I may start ${t.name}`, sub: 'Out of sight, whenever something is to be made with it. When this is off, I ask first.', on: t.allowed, change: async (yes) => take(await call('allow', { key: t.key, on: yes })) }),
      t.needs && ui.row({ title: t.here ? 'Where it is' : 'It is here, but I don’t see it?', sub: t.file || 'Show me the program, and I’ll use that one.', acts: [
        t.named && button('Look by myself', tried(async () => take(await call('place', { key: t.key, usual: true }))), 'quiet'),
        button(t.here ? 'Choose another' : 'Show me where', tried(async () => take(await call('place', { key: t.key }))))].filter(Boolean) }));
    const box = h('details', { class: `st-tool${t.here ? '' : ' away'}` }, h('summary', {}, h('span', { class: 'mark' }, icon(...SIGNS[t.kind])), h('span', { class: 'grow' }, h('b', {}, t.name), h('small', {}, t.makes)), h('span', { class: `st-there${t.here ? ' yes' : ''}` }, what), icon(...ICONS.chevron)), body);
    box.open = opened.has(t.key);
    box.addEventListener('toggle', () => (box.open ? opened.add(t.key) : opened.delete(t.key)));
    return box;
  }
  function drawPrograms() {
    const key = JSON.stringify(now.tools);
    if (programs.dataset.of === key) return;
    programs.dataset.of = key;
    const spot = programs.contains(document.activeElement) && document.activeElement.closest('details')?.querySelector('b')?.textContent, yes = here(), no = now.tools.filter((t) => !t.here);
    if (!now.tools.length) return programs.replaceChildren(ui.empty('No tools yet', 'They come with the next update.', { mark: icon(...ICONS.studio) }));
    const again = button('Look again', tried(() => busy(again, async () => take(await call('look')))), 'quiet');
    programs.replaceChildren(
      ui.section('Ready', { text: 'What I can make things with on this PC. Open one for three ideas that start at a click.', act: no.length ? again : null }, yes.length ? h('div', { class: 'card st-tools' }, ...yes.map(program)) : note('None of them is here yet. See below how to get one.', 'tip')),
      no.length ? ui.section('Not on this PC', { text: 'I never install a program by myself. Once one is there, I find it.' }, h('div', { class: 'card st-tools' }, ...no.map(program))) : '');
    if (spot) [...programs.querySelectorAll('summary')].find((s) => s.querySelector('b').textContent === spot)?.focus({ preventScroll: true });
  }

  // --- one thing -----------------------------------------------------------------------------------------
  const front = h('div', {}), page = h('div', { class: 'st-one', hidden: true });
  const sides = ui.tabs('Studio', [['made', 'Made', now.made.length], ['programs', 'Programs', now.tools.filter((t) => t.here).length]], side, (to) => ((side = to), drawSides()));
  let sound = null, last = null;
  const close = () => { shown = null; sound?.stop(); sound = null; page.hidden = true; front.hidden = false; page.replaceChildren(); draw(); };
  const openOne = tried(async (id) => {
    const p = await call('one', id);
    if (gone) return;
    shown = p;
    drawOne();
    front.hidden = true;
    page.hidden = false;
    detail({ title: p.title.slice(0, 80), key: p.id, close, open: () => openOne(p.id) });
    page.querySelector('h1')?.focus({ preventScroll: true });
  });
  function drawOne() {
    const p = shown, versions = p.rounds.filter((r) => r.pictured || r.score !== null), many = versions.length > 1;
    sound?.stop();
    sound = null;
    last = JSON.stringify([p.version, p.at]);
    const glass = h('div', { class: 'st-glass large' }), bar = h('div', { class: 'st-under' });
    let at = p.pages > 1 ? { page: 0 } : {};
    async function show(what, words_) {
      at = what;
      const src = p.pictured || what.n ? await get({ id: p.id, v: `${p.version}:${p.at}`, size: 'large', ...what }) : '';
      if (gone || at !== what) return;
      if (isPicture(src)) {
        const img = h('img', { alt: `${p.title.slice(0, 160)}${words_ ? `, ${words_}` : ''}` });
        img.src = src;
        await img.decode?.().catch(() => {});
        if (gone || at !== what) return;
        // The frame takes the shape of the picture, as far as there is room for it.
        glass.style.setProperty('--ratio', String(Math.max(1, Math.min(2.2, img.naturalWidth / img.naturalHeight || 1.6)).toFixed(3)));
        glass.replaceChildren(img);
      } else glass.replaceChildren(h('span', { class: 'st-waits' }, icon(...SIGNS[p.kind]), h('span', {}, p.sound ? '' : 'There is no picture of this one')));
      for (const b of cards.children) b.setAttribute?.('aria-pressed', String(Number(b.dataset.n) === what.n));
      if (p.pages > 1) turnTo?.replaceChildren(`${what.page === undefined ? 1 : what.page + 1} of ${p.pages}`);
    }
    const turnTo = p.pages > 1 ? h('span', { class: 'st-turn' }) : null, turning = (by) => show({ page: ((at.page || 0) + by + p.pages) % p.pages });
    if (turnTo) bar.append(small(ICONS.back, 'Page before', () => turning(-1)), turnTo, small(ICONS.next, 'Next page', () => turning(1)));
    if (p.sound) { sound = player(ui, { title: 'it', bytes: () => call('sound', { id: p.id }) }); }

    const cards = h('div', { class: 'st-versions' }, ...versions.map((r) => h('button', { 'data-n': String(r.n), 'aria-pressed': 'false', class: r.best ? 'best' : '', onclick: () => show(r.pictured ? { n: r.n } : {}, `version ${r.n}`) },
      photo(r.pictured ? { id: p.id, v: `${p.version}:${p.at}`, n: r.n } : null, p.kind), h('span', { class: 'st-line' }, h('b', {}, `Version ${r.n}`), r.best && h('span', { class: 'st-kept' }, icon(...KEPT), 'Kept'), score(h, r.score)),
      h('small', {}, r.asked && r.v > 1 ? h('em', {}, `You: ${r.asked}`) : '', r.findings.length ? `${first(r.findings.slice(0, 3).join(', '))}.` : r.score !== null ? 'Nothing left to better.' : ''))));
    const use = button('Use it in…', () => ui.menu(use, [
      { text: 'A document', icon: icon(...SIGNS.page), run: tried(async () => (await call('use', { id: p.id, as: 'document' }), toast('I’m writing a page about it.', ['Show me', () => go('crew')]))) },
      { text: 'Slides', icon: icon(...SIGNS.slides), run: tried(async () => (await call('use', { id: p.id, as: 'slides' }), toast('I’m making slides about it.', p.slides ? ['Show me', close] : ['Show me', () => go('crew')]))) },
      p.pictured && { text: 'Copy the picture', icon: icon(...ICONS.copy), run: tried(async () => (await call('use', { id: p.id, as: 'copy' }), toast('Copied. Paste it anywhere.'))) }].filter(Boolean)));
    const gives = (n, title, max) => h('span', { class: `st-ring ${tone(n)}`, role: 'img', 'aria-label': `${title}: ${points(n)} out of 10` }, h('b', {}, points(n)), max && h('small', {}, 'of 10'));
    const ring = p.score !== null && gives(p.score, 'Score', true);
    ring && ring.style.setProperty('--part', String(p.score * 10));
    const start = (more) => async (text) => { take(await call('begin', { text, ...more })); if (!gone) close(), detail(null), work.scrollIntoView({ block: 'nearest' }); };
    const change = speak({ label: 'What should be different?', placeholder: 'What should be different?', send: 'Change it', kind: 'main', run: start({ project: p.id }) });
    const like = button('Make another like it', tried(() => busy(like, () => start({ like: p.id })('')))), broken = p.files.filter((f) => !f.there);
    const files = p.files.map((f) => ui.row({ mark: ui.kind(f.name, icon(...ICONS.page)), title: f.name, sub: [f.what, f.there ? size(f.size) : 'No longer where I put it', f.changed && 'changed by you since'].filter(Boolean).join('  ·  '), acts: f.there ? [button('Show in folder', tried(() => call('show', { id: p.id, name: f.name })), 'quiet'), button('Open', tried(() => call('open', { id: p.id, name: f.name })))] : [] }));
    const older = p.older.map((name) => ui.row({ mark: ui.kind(name, icon(...ICONS.page)), title: name, acts: [button('Open', tried(() => call('open', { id: p.id, older: name })))] }));
    page.replaceChildren(...[
      h('header', { class: 'page-head st-head' }, h('h1', { tabindex: '-1', title: p.title }, p.title), h('p', {}, [p.toolName, ago(p.at), p.version > 1 && `changed ${p.version - 1 === 1 ? 'once' : `${p.version - 1} times`}`, p.usd > 0 && cents(p.usd)].filter(Boolean).join('  ·  ')),
        ui.acts({ quiet: button('Show in folder', tried(() => call('show', { id: p.id })), 'quiet'), main: p.files.some((f) => f.there) ? button('Open', tried(() => call('open', { id: p.id })), 'flow') : null })),
      broken.length === p.files.length && p.files.length ? ui.notice({ what: 'Its files are gone from where I put them', means: `They were in Documents, in Bob\\${p.folder}. I still know how it was made, so I can make it again.`, acts: [button('Make it again', tried(() => start({ project: p.id })('Make it again just as it was')), 'main')] }) : null,
      h('div', { class: 'st-show' },
        h('div', { class: 'st-look' }, glass, p.sound ? sound.el : null, turnTo && bar),
        h('div', { class: 'st-verdict' },
          ring && h('div', { class: 'st-sum' }, ring, h('div', {}, h('h2', {}, p.score >= 8 ? 'Up to my standard' : p.score >= 5 ? 'Good, not perfect' : 'Not good enough yet'), h('p', {}, p.findings.length ? `Still to better: ${p.findings.slice(0, 3).join(', ')}.` : 'I looked it over as a strict expert and found nothing left to better.'))),
          p.points.length ? h('ul', { class: 'st-points' }, ...p.points.map((x) => { const li = h('li', { title: x.why }, h('span', {}, x.name), h('b', {}, points(x.score)), h('i', { class: tone(x.score) }), x.why && h('small', {}, x.why)); li.style.setProperty('--part', `${(x.score || 0) * 10}%`); return li; })) : null,
          p.facts.length ? h('dl', { class: 'st-facts' }, ...p.facts.map(([k, v]) => h('div', {}, h('dt', {}, first(k)), h('dd', {}, v)))) : null,
          p.canChange && h('div', { class: 'st-change' }, h('h2', {}, 'Change something'), change.el, h('p', {}, 'The files you have now are kept beside the new ones.')))),
      many ? ui.section('How it got better', { text: 'Each version with my own score for it. Press one to see it large.' }, cards) : null,
      p.files.length ? ui.group('Files', ...files) : null,
      older.length ? ui.fold(`Earlier versions (${older.length})`, h('div', { class: 'card' }, ...older)) : null,
      ui.fold('What you asked for', h('div', { class: 'card k-free' }, h('p', { class: 'st-brief' }, p.brief), p.request !== p.brief ? h('p', { class: 'st-brief' }, p.request) : null)),
      h('div', { class: 'acts st-foot' }, button('Forget it', tried(async () => {
        const made = await call('forget', p.id);
        close();
        detail(null);
        take({ made });
        toast('Forgotten. The files stay in your documents.', ['Undo', tried(async () => { const back = await call('back'); if (back) take({ made: back }); })]);
      }), 'quiet danger away'), use, p.canChange && like)].filter(Boolean));
    show(at);
  }

  // --- all of it --------------------------------------------------------------------------------------------
  const body = h('div', { class: 'st-side' });
  function drawSides() {
    const count = [now.made.length, now.tools.filter((t) => t.here).length];
    sides.querySelectorAll('small').forEach((s, i) => (s.textContent = String(count[i])));
    if (side === 'made') drawShelf();
    else drawPrograms();
    const want = side === 'made' ? shelf : programs;
    if (body.firstChild !== want) body.replaceChildren(want);
  }
  function draw() {
    if (gone || shown) return;
    keyless.hidden = !!now.hasKey;
    drawChooser();
    drawIdeas();
    drawWork();
    drawSides();
  }
  const keyless = h('p', { class: 'note signed wait', hidden: true }, icon(...ICONS.key), h('span', {}, 'I need your OpenAI key before I can make anything. ', ui.link('Add it in Settings', () => go('settings', 's-key'))));
  front.append(head('Studio', 'I make it out of sight while you do something else.'), keyless, desk, work, h('div', { class: 'st-sides' }, sides), body);
  el.classList.add('st');
  el.append(front, page);
  on((data) => {
    if (gone) return;
    now = { ...now, ...data };
    if (!shown) return draw();
    const p = data.made?.find((x) => x.id === shown.id);
    if (p && JSON.stringify([p.version, p.at]) !== last && !page.contains(document.activeElement?.closest?.('textarea'))) call('one', p.id).then((one) => shown?.id === one.id && ((shown = one), drawOne()), () => {});
  });
  draw();
  if (wanted && wanted !== 'programs') await openOne(wanted);
  const clock = setInterval(() => now.making.length && !shown && drawWork(), 20e3);
  return () => { gone = true; clearInterval(clock); seen.disconnect(); sound?.stop(); };
}
