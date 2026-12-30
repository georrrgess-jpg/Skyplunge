// Study guides: a shelf of them, one to be read part by part, its cheat sheet as it will be printed, and the place where they
// explain a part to Bob. What stands in a guide was written by a model: it goes in as text, never as HTML.
import { ICONS } from '../icons.js';
import { coach, cover, dial, drawn, figure, maths, prose, rich, styled } from './learn.js';
import { fit, sheetPaper } from './guides-paper.js';

await Promise.all([styled('home/guides.css'), styled('home/guides-paper.css')]);

const LARGEST = 40e6; // bytes of a dropped file
const TRY = ['Photosynthesis', 'The French Revolution', 'Supply and demand'];
const count = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const percent = (n) => Math.round(n * 100);
const reduced = () => document.documentElement.classList?.contains('calm');

export async function mount(el, { call, on, ui, go, open: first, detail }) {
  const { h, button, acts } = ui, sign = (name) => ui.icon(...ICONS[name]), page = () => document.getElementById('page');
  let state = await call('view'), at = null, guide = null, words = '', sought = ''; // at: { id, sheet } or { teach: true }, or null on the shelf
  const looks = new Map(); // the covers, by guide and title
  const attempt = async (fn) => {
    try {
      return (await fn()) ?? true;
    } catch (e) {
      ui.toast(e.message);
      return false;
    }
  };
  const icon = (name, label, onclick, cls = '') => h('button', { class: `icon-btn ${cls}`.trim(), 'aria-label': label, title: label, onclick }, sign(name));
  const say = (t) => rich(t);

  // --- a new one -------------------------------------------------------------------------------------
  const want = h('textarea', { class: 'input', rows: '1', placeholder: 'A topic, or paste your notes', 'aria-label': 'A topic, or your notes', oninput: () => ((words = want.value), ready()), onkeydown: (e) => e.key === 'Enter' && !e.shiftKey && !want.value.includes('\n') && (e.preventDefault(), write()) });
  let sheet = false, follows = false; // follows: what is being written now was asked for here, so it opens with its first part
  const go1 = button('Write it', () => write(), 'main'), pick = button('Choose a file', () => make('file', {})), cards = button('From my cards', () => ui.menu(cards, state.decks.map((d) => ({ text: `${d.name}, ${count(d.count, 'card')}`, icon: sign('cards'), run: () => make('deck', { id: d.id }) }))));
  pick.prepend(sign('folder'));
  cards.prepend(sign('cards'));
  const note = h('p', { class: 'sg-note' });
  const ready = () => {
    const off = !!state.making || !state.hasKey, notes = want.value.length > 200 || /\n.*\n/.test(want.value);
    go1.disabled = off || want.value.trim().length < 2;
    pick.disabled = cards.disabled = off;
    cards.hidden = !state.decks.length;
    note.replaceChildren(...(!state.hasKey ? [sign('key'), h('span', {}, 'To write new ones I need your OpenAI key.'), button('Add it in Settings', () => go('settings'), 'quiet')]
      : [sign('lock'), h('span', {}, notes ? 'Your notes go to OpenAI once. The guide stays on this PC, and what is not in your notes is marked.' : 'Notes go to OpenAI once, and the guide stays on this PC. For a topic alone, I write from general knowledge.')]));
  };
  /** Writes one. It opens by itself as soon as its first part is there. */
  async function make(how, data) {
    follows = true;
    const mine = attempt(() => call(how, { ...data, sheet }));
    if (['topic'].includes(how)) want.value = words = '';
    ready();
    const id = await mine;
    if (typeof id === 'string' && el.isConnected && (sheet || follows)) enter({ id, ...(sheet && { sheet: true }) });
    follows = false;
    if (id === false && how === 'topic' && !want.value) want.value = words = data.text;
    ready();
  }
  const write = () => want.value.trim().length > 1 && !go1.disabled && make('topic', { text: want.value });
  const intake = h('section', { class: 'sg-in' }, want,
    h('div', { class: 'sg-in-foot' }, ui.seg('What it is to be', [[false, 'Study guide'], [true, 'Cheat sheet']], false, (v) => (sheet = v)), h('span', { class: 'grow' }), cards, pick, go1), note);
  const over = (e) => {
    if (at || ![...(e.dataTransfer?.types || [])].includes('Files')) return;
    e.preventDefault();
    intake.classList.toggle('over', e.type !== 'drop');
  };
  el.addEventListener('dragover', over);
  el.addEventListener('dragleave', (e) => !el.contains(e.relatedTarget) && intake.classList.remove('over'));
  el.addEventListener('drop', async (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file || at) return;
    over(e);
    if (state.making) return ui.toast('I’m still writing the guide before this one.');
    if (file.size > LARGEST) return ui.toast('That file is too large for me.');
    make('drop', { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
  });

  // --- the shelf -------------------------------------------------------------------------------------
  /** The cover comes a moment later than the words. */
  function art(g, size = '') {
    const key = `${g.id} ${g.title}`, box = h('span', { class: 'sg-art' });
    const put = (look) => look && (box.replaceChildren(cover(look, size)), box.parentElement?.classList.add(`hue-${look.hue}`));
    if (looks.has(key)) box.append(cover(looks.get(key), size));
    else (box.append(cover(null, size))), Promise.resolve(call('look', g.id)).then((look) => (looks.set(key, look), put(look)), () => {});
    return box;
  }
  const hueOf = (g) => `hue-${looks.get(`${g.id} ${g.title}`)?.hue || 'amber'}`;
  const facts = (g) => [g.id === state.making?.guide ? 'Being written' : g.todo ? 'Not finished' : count(g.count, 'part'), g.minutes > 0 ? `${g.minutes} min${g.seen ? ' left' : ''}` : g.count ? 'Read' : ''].filter(Boolean).join(' · ');
  const FROM = { topic: 'General knowledge', example: 'To try it out' };
  function more(g, b, close) {
    ui.menu(b, [
      { text: 'Cheat sheet', icon: sign('page'), run: () => enter({ id: g.id, sheet: true }) },
      { text: 'Print the guide', icon: sign('text'), run: () => attempt(() => call('print', { guide: g.id, kind: 'guide' })) },
      { text: 'Save as PDF', icon: sign('folder'), run: () => attempt(async () => ui.toast(await call('pdf', { guide: g.id, kind: 'guide' }))) },
      null,
      { text: 'Rename', icon: sign('brush'), run: () => rename(g) },
      { text: 'Start afresh', icon: sign('rewind'), run: () => attempt(() => call('afresh', g.id)) },
      { text: 'Delete', icon: sign('bin'), danger: true, run: () => (close?.(), remove(g)) },
    ]);
  }
  function rename(g) {
    const box = h('input', { class: 'input', type: 'text', maxlength: '80', 'aria-label': 'Name of the guide' });
    box.value = g.title;
    const save = async (close) => (await attempt(() => call('rename', { id: g.id, title: box.value }))) && close();
    ui.dialog({ title: 'Rename this guide', body: box, first: box, acts: (close) => (box.addEventListener('keydown', (e) => e.key === 'Enter' && save(close)), acts({ quiet: button('Cancel', () => close(), 'quiet'), main: button('Rename', () => save(close), 'main') })) });
  }
  async function remove(g) {
    if (!(await attempt(() => call('remove', g.id)))) return;
    if (at?.id === g.id) enter(null);
    ui.toast(`“${g.title}” is deleted.`, ['Undo', () => attempt(() => call('undo'))]);
  }
  function book(g) {
    const dots = h('button', { class: 'icon-btn', 'aria-label': `More about ${g.title}`, onclick: (e) => (e.stopPropagation?.(), more(g, dots)) }, sign('more'));
    const bar = g.seen > 0 && ui.meter(`How much of ${g.title} you have read`, g.seen / Math.max(1, g.count));
    return h('article', { class: `sg-book ${hueOf(g)}` },
      h('button', { class: 'sg-open', 'aria-label': `Open ${g.title}, ${facts(g)}`, onclick: () => enter({ id: g.id }) }, art(g), h('b', {}, ...say(g.title)), h('small', {}, facts(g)), h('small', { class: 'sg-of' }, FROM[g.kind] || g.source || 'Your notes')), bar || h('span', { class: 'fill none', 'aria-hidden': 'true' }), dots);
  }
  /** The one they are in the middle of, with the one thing to press. */
  function onward(g) {
    const n = Math.min(g.count, g.seen + 1);
    return h('section', { class: `onward ${hueOf(g)}` }, art(g, 'large'), h('div', { class: 'grow' }, h('h2', {}, ...say(g.title)), h('p', {}, ...say(g.idea)), h('div', { class: 'far' }, g.seen > 0 && ui.meter('How much you have read', g.seen / g.count), h('span', {}, g.seen ? `${g.seen} of ${g.count} read, ${g.minutes} min left` : facts(g)))),
      button(g.seen ? `Go on with part ${n}` : 'Start reading', () => enter({ id: g.id }), 'flow big'));
  }
  const find = h('input', { class: 'input', type: 'search', placeholder: 'Find a guide', 'aria-label': 'Find a guide', oninput: () => ((sought = find.value.trim().toLowerCase()), shelve()) });
  const grid = h('div', { class: 'sg-shelf' });
  function shelve() {
    const list = state.guides.filter((g) => !sought || `${g.title} ${g.idea} ${g.source}`.toLowerCase().includes(sought));
    grid.replaceChildren(...(list.length ? list.map(book) : [ui.empty('No guide like that', 'Try another word, or write one about it above.')]));
  }
  function writing(m) {
    const mine = m.guide && state.guides.find((g) => g.id === m.guide);
    return h('section', { class: 'sg-making', role: 'status' }, h('i', {}), h('div', { class: 'grow' }, h('b', {}, m.sheet ? `Making the cheat sheet on ${m.name}` : `Writing ${m.name}`), h('small', {}, mine ? `${count(mine.count, 'part')} so far${m.all > 1 ? `, piece ${Math.min(m.done + 1, m.all)} of ${m.all} of your notes` : ''}` : 'Reading it and finding its thread. The first part comes in a few seconds.')),
      button('Cancel', () => attempt(() => call('cancel')), 'quiet'), mine && button('Read along', () => enter({ id: mine.id })));
  }
  function shelf() {
    const { guides } = state, started = guides.filter((g) => g.at && g.seen < g.count).sort((a, b) => b.at - a.at)[0], own = guides.filter((g) => g.kind !== 'example'), only = !own.length && guides[0];
    shelve();
    find.hidden = guides.length < 7;
    return [
      state.making && writing(state.making),
      started && !only && onward(started),
      intake,
      !own.length && state.hasKey && !state.making && h('div', { class: 'sg-try' }, h('span', {}, 'For example'), ...TRY.map((t) => button(t, () => ((want.value = words = t), ready(), want.focus())))),
      only && h('section', { class: 'group' }, h('h2', {}, 'Here is one to begin with'), onward(only)),
      own.length > 0 && h('section', { class: 'group' }, h('h2', {}, 'Your guides', find), grid),
      ui.notes('Just say it', [
        [sign('book'), 'From notes or a topic', '“Make a study guide from my history notes”, “a cheat sheet for my chemistry exam”'],
        [sign('ear'), 'While you read', '“Read me the first part”, “next part”, “simpler”, “an example from football”'],
        [sign('speak'), 'To see what stayed', '“Let me explain it to you”, “quiz me on this”, “give me a mnemonic for the planets”'],
      ]),
    ];
  }

  // --- a guide ----------------------------------------------------------------------------------------
  const parts = new Map(); // id -> { el, told, sig, update }
  let toc = null, tail = null, top = null, here = '', eyes = null, feet = null, hush = 0, late = 0;
  const added = (x, what = 'Not in your notes') => guide.noted && x?.own && h('span', { class: 'sg-own', title: 'I added this so that your notes can be understood.' }, what);
  /** A sentence of the notes that it rests on, opened by a small sign. */
  function rests(x) {
    if (!guide.noted || x.own || !x.from) return null;
    const q = h('q', { class: 'sg-from' }, x.from), b = h('button', { class: 'sg-src', 'aria-label': 'What your notes say', title: 'What your notes say', 'aria-expanded': 'false', onclick: () => { q.hidden = !q.hidden; b.setAttribute('aria-expanded', String(!q.hidden)); } }, sign('text'));
    q.hidden = true;
    return [b, q];
  }
  function passage(x) {
    const all = prose(x.t), end = all.at(-1), more1 = rests(x);
    if (x.own) end?.append?.(' ', added(x) || '');
    if (more1 && end) end.append(' ', more1[0]);
    return [...all, more1 && more1[1]].filter(Boolean);
  }
  const formula = (f) => h('div', { class: 'sg-formula' }, h('div', {}, maths(f.f, { large: true })), f.where.length > 0 && h('dl', {}, ...f.where.map(([s, m]) => h('div', {}, h('dt', {}, maths(s)), h('dd', {}, ...say(m))))), added(f));
  const pic = (f) => { const e = f && figure(f); if (e && f.own && guide.noted) e.lastChild.append(' ', added(f)); return e; };

  const WAYS = { simpler: 'Simpler', deeper: 'Deeper' };
  /** What is told of a part, as it is, simpler or deeper, and what was added to it: another way to put it, an example from their field. */
  function told(p) {
    const box = h('div', { class: 'sg-told' }), w = p.way && p.ways[p.way], what = w || p;
    const ask = async (b, way, field) => (await attempt(() => ui.busy(b, () => call('way', { guide: guide.id, part: p.id, way, ...(field && { field }) })))) && refresh();
    const choice = ui.seg('How it is told', [['simpler', 'Simpler'], ['', 'As it is'], ['deeper', 'Deeper']], p.way, async (way) => {
      const b = [...choice.children].find((x) => x.getAttribute('aria-checked') === 'true');
      if (way && !p.ways[way]) b.classList.add('thinking'), choice.setAttribute('aria-busy', 'true');
      const ok = await attempt(() => call('way', { guide: guide.id, part: p.id, way }));
      b.classList.remove('thinking'), choice.removeAttribute('aria-busy');
      if (ok) await refresh(way || 'as it is');
      else paint();
      parts.get(p.id)?.el.querySelector('.seg [aria-checked="true"]')?.focus({ preventScroll: true });
    });
    const other = !p.ways.another && button('Put it another way', () => ask(other, 'another'), 'quiet');
    const field = button(p.ways.field ? 'Another field' : state.field ? `An example from ${state.field}` : 'An example from my field', () => (state.field && !p.ways.field ? ask(field, 'field') : askField(p, (f) => ask(field, 'field', f))), 'quiet');
    box.append(...what.say.flatMap(passage), ...(w ? [w.figure && pic(w.figure), ...w.formulas.map(formula)] : [pic(p.figure), ...p.formulas.map(formula)]).filter(Boolean),
      h('div', { class: 'sg-ways' }, choice, other || '', field),
      ...['another', 'field'].filter((k) => p.ways[k]).map((k) => h('div', { class: 'sg-extra' }, h('b', {}, k === 'field' ? `From ${p.ways[k].field}` : 'Another way to put it', p.ways[k].title && h('span', {}, ...say(p.ways[k].title))), ...p.ways[k].say.flatMap((x) => passage({ ...x, own: false, from: '' })), pic(p.ways[k].figure) || '')));
    return box;
  }
  function askField(p, then) {
    const box = h('input', { class: 'input', type: 'text', maxlength: '80', placeholder: 'Nursing, football, cooking', 'aria-label': 'Your field' });
    box.value = state.field || '';
    const done = (close) => box.value.trim() && (close(), then(box.value.trim()));
    ui.dialog({ title: 'What do you know well?', text: 'I’ll take my examples from there. You can change it any time.', body: box, first: box, acts: (close) => (box.addEventListener('keydown', (e) => e.key === 'Enter' && done(close)), acts({ quiet: button('Cancel', () => close(), 'quiet'), main: button('Give me one', () => done(close), 'main') })) });
  }
  /** Words and meanings. With the meanings hidden, each shows when its word is pressed. */
  function terms(list) {
    let hidden = false;
    const all = list.map((t) => {
      const m = h('dd', {}, ...say(t.m), ' ', added(t) || ''), b = h('button', { onclick: () => hidden && show(m.classList.contains('hidden')) }, ...say(t.w));
      const show = (yes) => (m.classList.toggle('hidden', !yes), b.setAttribute('aria-expanded', String(yes)), m.setAttribute('aria-hidden', String(!yes)));
      m.addEventListener('click', () => hidden && show(m.classList.contains('hidden')));
      return { el: h('div', {}, h('dt', {}, b), m), show, b };
    });
    const flip = button('Hide the meanings', () => {
      hidden = !hidden;
      flip.textContent = hidden ? 'Show the meanings' : 'Hide the meanings';
      box.classList.toggle('testing', hidden);
      all.forEach((x) => (x.show(!hidden), x.b.disabled = !hidden));
    }, 'quiet');
    all.forEach((x) => (x.b.disabled = true));
    const box = h('div', { class: 'sg-terms' }, h('div', { class: 'sg-side' }, h('h3', {}, 'Words to know'), flip), h('dl', {}, ...all.map((x) => x.el)));
    return box;
  }
  const check = (list) => h('div', { class: 'sg-check' }, h('h3', {}, 'Check yourself'), ...list.map((c) => {
    const more1 = rests(c);
    return h('details', {}, h('summary', {}, h('span', {}, ...say(c.q)), sign('chevron')), h('div', {}, h('p', {}, ...say(c.a), ' ', added(c) || '', more1 && more1[0]), more1 && more1[1]));
  }));
  function section(p, i) {
    const box = h('section', { class: 'sg-part', id: `part-${p.id}`, tabindex: '-1', 'aria-labelledby': `head-${p.id}` });
    const dots = icon('more', `More about ${p.title}`, () => ui.menu(dots, [
      { text: 'Read it to me', icon: sign('sound'), run: () => attempt(() => call('read', ids(p))) },
      { text: 'Show it on the board', icon: sign('brush'), run: () => attempt(() => call('board', ids(p))) },
      { text: 'Quiz me on this', icon: sign('quiz'), run: () => quiz(p) },
      state.practise && { text: 'Practice this', icon: sign('page'), run: () => attempt(async () => (await call('practise', ids(p)), go('sheets'))) },
      { text: 'Explain it to Bob', icon: sign('speak'), run: () => teach(p) },
    ].filter(Boolean)));
    const knows = h('div', { class: 'sg-knows', role: 'group', 'aria-label': `How well you know “${p.title}”` });
    const mark = (know) => attempt(() => call('mark', { ...ids(p), know: p1().know === know ? '' : know })).then((ok) => ok && refresh());
    const p1 = () => guide.parts.find((x) => x.id === p.id) || p;
    const not = button('Not yet', () => mark('not')), yes = button('I know this', () => mark('yes')), mine = button('Explain it back', () => teach(p), 'quiet');
    yes.prepend(sign('check'));
    mine.prepend(sign('speak'));
    knows.append(not, yes);
    let area = told(p);
    box.append(...[
      h('header', {}, h('h2', { id: `head-${p.id}` }, h('i', { 'aria-hidden': 'true' }, String(i + 1)), h('span', {}, ...say(p.title))), dots),
      area,
      p.example && h('div', { class: 'sg-example' }, h('h3', {}, ...say(p.example.title || 'For example'), ' ', added(p.example, 'My own example') || ''), ...passage({ t: p.example.t })),
      p.terms.length > 0 && terms(p.terms),
      p.mistakes.length > 0 && h('div', { class: 'sg-mistakes' }, ...p.mistakes.map((m) => h('div', {}, h('p', {}, h('b', {}, 'People often think'), ...say(m.think)), h('p', {}, h('b', {}, 'But'), h('span', {}, ...say(m.but), ' ', added(m) || ''))))),
      p.hook && h('p', { class: 'sg-hook' }, sign('bulb'), h('span', {}, h('small', {}, 'To remember it'), ...say(p.hook.t))),
      p.check.length > 0 && check(p.check),
      h('footer', {}, knows, mine),
    ].filter(Boolean));
    const sigOf = (x) => JSON.stringify([x.way, x.ways, state.field]);
    let sig = sigOf(p);
    return { el: box, foot: box.lastChild, update(x) {
      if (sigOf(x) !== sig) {
        const next = told(x);
        area.replaceWith(next);
        if (area.isConnected === false || next.isConnected) ui.arrive(next, { y: 6 });
        area = next;
        sig = sigOf(x);
      }
      for (const [b, k] of [[not, 'not'], [yes, 'yes']]) b.classList.toggle('on', x.know === k), b.setAttribute('aria-pressed', String(x.know === k));
    } };
  }
  const ids = (p) => ({ guide: guide.id, part: p.id });
  const quiz = (p) => attempt(async () => (await call('quiz', { guide: guide.id, ...(p && { part: p.id }) }), go('study')));
  const teach = (p) => attempt(async () => (await call('teach', { guide: guide.id, ...(p && { part: p.id }) }), enter({ teach: true, id: guide.id })));

  function contents() {
    const list = h('ol', {}), sum = h('div', { class: 'sg-sum' }), box = h('nav', { class: 'sg-toc', 'aria-label': 'Parts of this guide' }, list, sum);
    const had = new Map(); // the buttons stay, since the keyboard may be on one of them
    box.update = () => {
      guide.parts.forEach((p, i) => {
        const state1 = p.know === 'yes' || p.level >= 0.8 ? 'known' : p.know === 'not' ? 'not' : p.seen ? 'seen' : '';
        let b = had.get(p.id);
        if (!b) {
          b = h('button', { onclick: () => jump(p.id) }, h('i', { 'aria-hidden': 'true' }), h('span', {}, ...say(p.title)));
          had.set(p.id, b);
          list.append(h('li', {}, b));
        }
        b.className = `${state1}${p.id === here ? ' here' : ''}`.trim();
        if (p.id === here) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
        b.title = { known: 'You know this', not: 'Not known yet', seen: 'Read' }[state1] || 'Not read yet';
        b.setAttribute('aria-label', `Part ${i + 1}, ${p.title}${{ known: ', known', not: ', not yet known', seen: ', read' }[state1] || ''}`);
        b.firstChild.replaceChildren(...(state1 === 'known' ? [sign('check')] : []));
      });
      const g = percent(guide.grasp);
      sum.replaceChildren(ui.meter('How well you know it', guide.grasp), h('span', {}, g ? `${g}% understood` : 'Not begun'), guide.minutes ? h('span', {}, `${guide.minutes} min left`) : '');
    };
    return box;
  }
  /** What stands below the last part: what is still being written, what was broken off, or what to do now that it is read. */
  function ending() {
    const box = h('div', { class: 'sg-end' }), m = state.making?.guide === guide.id && state.making;
    if (m) box.append(h('div', { class: 'sg-coming', role: 'status' }, h('span', {}, h('i', {}), 'Writing the next part'), ui.bones(2), button('That’s enough', () => attempt(() => call('cancel')), 'quiet')));
    else if (guide.todo) box.append(coach('note', 'What is here is whole and stays. I can write the rest now.', { title: 'This guide stopped halfway', more: [acts({ quiet: button('It’s enough like this', () => attempt(() => call('enough', guide.id)), 'quiet'), main: button('Go on', () => attempt(() => call('more', guide.id)), 'main') })] }));
    else box.append(h('h2', {}, 'That was all of it'), h('p', {}, 'Look again tomorrow. Until then, bringing it back yourself helps most.'), acts({ quiet: button('Cheat sheet', () => enter({ id: guide.id, sheet: true })), other: button('Explain it all to Bob', () => teach(null)), main: button('Quiz me', () => quiz(null), 'main') }));
    if (guide.left) box.append(h('p', { class: 'sg-left' }, `${guide.left}.`));
    return box;
  }
  function jump(id, smooth = true) {
    const p = parts.get(id);
    if (!p) return;
    here = id;
    hush = Date.now() + 700; // on the way there it passes others
    p.el.scrollIntoView?.({ behavior: smooth && !reduced() ? 'smooth' : 'auto', block: 'start' });
    p.el.focus?.({ preventScroll: true });
    call('here', { guide: guide.id, part: id });
    toc.update();
  }
  function step(by) {
    const i = guide.parts.findIndex((p) => p.id === here), to = guide.parts[Math.max(0, i + by)];
    if (to) jump(to.id);
  }
  /** Notices which part is being read, and that one has been read to its end. */
  function watch() {
    eyes?.disconnect();
    feet?.disconnect();
    if (typeof IntersectionObserver === 'undefined') return;
    clearTimeout(late);
    // Read off the page and not off the notices, which come only for what changed.
    const look = (after) => {
      if (Date.now() < hush) return void (clearTimeout(late), (late = setTimeout(look, hush - Date.now() + 20, true)));
      const box = page()?.getBoundingClientRect(), at2 = (p) => p.el.getBoundingClientRect().top - box.top;
      if (!box?.height || !guide) return;
      const was = after && parts.get(here), top2 = was && at2(was);
      if (was && top2 >= -60 && top2 < box.height) return; // what was chosen is in sight: a short last part never reaches the top
      const id = [...parts].filter(([, p]) => at2(p) <= box.height * 0.33).at(-1)?.[0] || guide.parts[0]?.id;
      if (!id || id === here) return;
      here = id;
      call('here', { guide: guide.id, part: id });
      toc.update();
    };
    eyes = new IntersectionObserver(() => look(false), { root: page(), rootMargin: '-28% 0px -62% 0px' });
    feet = new IntersectionObserver((seen) => {
      for (const e of seen) {
        const id = e.isIntersecting && [...parts].find(([, p]) => p.foot === e.target)?.[0], p = id && guide?.parts.find((x) => x.id === id);
        if (p && !p.seen) (p.seen = true), attempt(() => call('mark', { ...ids(p), seen: true })).then(() => refresh());
      }
    }, { root: page(), threshold: 0.6 });
    for (const p of parts.values()) eyes.observe(p.el), feet.observe(p.foot);
  }
  const ORIGIN = { topic: () => 'Written from general knowledge', example: () => 'Written from general knowledge', deck: () => `From your cards “${guide.source}”`, notes: () => `From ${guide.source || 'your notes'}` };
  function reader() {
    const dots = icon('more', 'More about this guide', () => more(guide, dots));
    top = h('header', { class: 'sg-top' }, cover(guide.look, 'large'), h('h1', { tabindex: '-1' }, ...say(guide.title)), guide.idea && h('p', { class: 'sg-idea' }, ...say(guide.idea)),
      h('div', { class: 'sg-meta' }, h('span', { class: 'grow' }, [ORIGIN[guide.kind](), count(guide.count, 'part'), guide.minutes && `${guide.minutes} min`].filter(Boolean).join(' · ')), button('Cheat sheet', () => enter({ id: guide.id, sheet: true })), guide.play && button('Try it in Discover', () => attempt(() => call('play', guide.id))), dots));
    toc = contents();
    parts.clear();
    const column = h('div', { class: 'sg-column' });
    guide.parts.forEach((p, i) => { const s = section(p, i); parts.set(p.id, s); column.append(s.el); });
    tail = ending();
    column.append(tail);
    const box = h('div', { class: `sg-read hue-${guide.look?.hue || 'amber'}` }, top, h('div', { class: 'sg-body' }, column, toc));
    return box;
  }
  /** Only what is new is put in: they are reading. */
  function paint() {
    if (!guide || !toc) return;
    guide.parts.forEach((p, i) => {
      if (!parts.has(p.id)) {
        const s = section(p, i);
        parts.set(p.id, s);
        tail.before ? tail.before(s.el) : tail.parentElement?.append(s.el);
        ui.arrive(s.el, { y: 10 });
        eyes?.observe(s.el);
        feet?.observe(s.foot);
      }
      parts.get(p.id).update(p);
    });
    const sig = JSON.stringify([guide.id, state.making?.guide === guide.id, guide.todo, guide.left]);
    if (sig !== tail.sig) {
      const next = Object.assign(ending(), { sig });
      tail.replaceWith(next);
      tail = next;
    }
    toc.update();
  }
  async function refresh(said) {
    if (!at?.id) return;
    const id = at.id, next = await attempt(() => call('guide', id));
    if (at?.id !== id) return;
    if (!next?.parts) return enter(null);
    const renamed = guide && (guide.title !== next.title || guide.idea !== next.idea);
    guide = next;
    if (renamed && !at.sheet && !at.teach) return draw();
    if (!at.sheet && !at.teach) paint();
    if (typeof said === 'string') ui.tell(`Told ${said}`);
  }

  // --- the cheat sheet ---------------------------------------------------------------------------------
  let fitting = null; // keeps the sheet that is open as large as there is room for
  async function cheat() {
    const data = await call('paper', { guide: guide.id }), paper = sheetPaper(data, { doc: document, rich, maths, svg: drawn });
    const frame = h('div', { class: 'sg-frame' }, h('div', { class: 'sg-hold' }, paper)), b = button('Print', () => attempt(() => ui.busy(b, () => call('print', { guide: guide.id, kind: 'sheet' }))), 'main');
    const pdf = button('Save as PDF', () => attempt(() => ui.busy(pdf, async () => ui.toast(await call('pdf', { guide: guide.id, kind: 'sheet' })))));
    b.prepend(sign('page'));
    const size = () => { // as large as there is room, and never larger than it will be printed
      const w = paper.offsetWidth || 793, k = Math.min(1, (frame.clientWidth || w) / w);
      frame.firstChild.style.transform = `scale(${k})`;
      frame.style.height = `${(paper.offsetHeight || 1120) * k}px`;
    };
    const lay = () => { try { fit(paper); size(); } catch { /* it is not on the page any more */ } };
    setTimeout(() => (document.fonts?.ready || Promise.resolve()).then(lay));
    fitting?.disconnect();
    if (typeof ResizeObserver !== 'undefined') (fitting = new ResizeObserver(size)).observe(frame);
    return [h('header', { class: 'sg-sheet-top' }, h('h1', { tabindex: '-1' }, 'Cheat sheet'), h('p', {}, `${guide.title}, on one page`), acts({ quiet: button('Read the guide', () => enter({ id: guide.id }), 'quiet'), other: pdf, main: b })), frame];
  }

  // --- explaining it to Bob ---------------------------------------------------------------------------------
  const mouth = h('textarea', { class: 'input', rows: '6', maxlength: '6000', onkeydown: (e) => e.key === 'Enter' && e.ctrlKey && hand() });
  let nudge = '';
  async function hand() {
    if (!mouth.value.trim() && !state.teaching?.told) return mouth.focus();
    const text = mouth.value;
    nudge = '';
    if (await attempt(() => call('explain', text))) mouth.value = '';
  }
  const STATE = { right: ['check', 'You had it'], partly: ['forward', 'Partly'], missing: ['plus', 'Was missing'] };
  function teaching(t) {
    if (stage !== (stage = t.stage) && t.stage !== 'judging') mouth.value = ''; // what was in it has been heard
    const again = () => attempt(() => call('teach', t.part ? { guide: t.guide, part: t.part } : t.guide ? { guide: t.guide } : {}));
    const leave = () => (t.guide ? enter({ id: t.guide }) : enter(null)), thinking = t.stage === 'judging', r = t.result;
    const stuck = button('I’m stuck', async () => { const s = await attempt(() => call('stuck')); if (typeof s === 'string') (nudge = s), draw(); }, 'quiet'), send = button(thinking ? 'Listening to what you said' : t.stage === 'ask' ? 'Answer' : 'That’s it', hand, 'main');
    send.disabled = stuck.disabled = mouth.disabled = thinking;
    mouth.setAttribute('placeholder', t.stage === 'ask' ? 'Your answer' : 'In your own words, spoken or typed');
    mouth.setAttribute('aria-label', t.stage === 'ask' ? 'Your answer' : 'Your explanation');
    mouth.rows = t.stage === 'ask' ? 3 : 7;
    const field = h('div', { class: 'sg-mouth' }, t.told && t.stage === 'tell' && h('p', { class: 'sg-heard' }, sign('mic'), h('span', {}, t.told)), mouth, nudge && h('p', { class: 'sg-nudge' }, sign('bulb'), nudge), h('div', { class: 'sg-in-foot' }, h('small', { class: 'grow' }, thinking ? '' : 'Ctrl+Enter sends it. By voice, end with “that’s it”.'), stuck, send));
    const list = [h('header', { class: 'sg-teach-top' }, h('h1', { tabindex: '-1' }, 'Explain ', h('em', {}, ...say(t.name || 'it'))), h('p', {}, r ? 'This is what I heard.' : 'Tell me as if I had never heard of it. What you can say in your own words, you have understood.'), button(t.guide ? 'Back to the guide' : 'Stop here', () => (attempt(() => call('leave')), leave()), 'quiet'))];
    if (!r) return [...list, field];
    const right = r.points.filter((p) => p.state === 'right').length, n = percent(r.score);
    const grew = t.history.length > 1 ? n - percent(t.history.at(-2)) : 0;
    list.push(h('section', { class: 'sg-result' }, dial(r.score, [h('b', {}, `${n}%`), h('span', {}, 'understood')], `${n} percent understood`),
      h('div', { class: 'grow' }, h('h2', {}, right === r.points.length ? 'You had all of it' : `${right} of ${r.points.length} points were clear`), r.good && h('p', {}, r.good), grew > 0 && h('p', { class: 'sg-grew' }, sign('up'), `${grew} more than last time`),
        t.history.length > 1 && h('div', { class: 'sg-growth', role: 'img', 'aria-label': `Your tries: ${t.history.map((s) => `${percent(s)} percent`).join(', ')}` }, ...t.history.slice(-10).map((s) => { const i = h('i', {}); i.style.height = `${Math.max(6, s * 100)}%`; return h('span', {}, i); })))));
    if (r.wrong.length) list.push(...r.wrong.map((w) => h('div', { class: 'sg-wrong' }, sign('close'), h('div', {}, h('p', {}, 'You said “', w.said, '”.'), h('p', {}, h('b', {}, ...say(w.true)))))));
    if (t.stage === 'ask' || (thinking && t.ask)) list.push(h('section', { class: 'sg-ask' }, h('h2', {}, ...say(t.ask)), field));
    list.push(h('ul', { class: 'sg-points' }, ...r.points.map((p) => h('li', { class: p.state }, h('span', { class: 'mark', 'aria-hidden': 'true' }, sign(STATE[p.state][0])), h('div', {}, h('b', {}, ...say(p.point)), h('small', {}, STATE[p.state][1], p.said && `: “${p.said}”`))))));
    if (nudge && t.stage === 'done') list.push(coach('note', nudge, { title: 'The answer' }));
    if (t.stage === 'done') list.push(acts({ quiet: button(t.guide ? 'Read it again' : 'Done', () => (attempt(() => call('leave')), leave()), 'quiet'), main: button('Explain it once more', again, 'main') }));
    return list;
  }

  // --- all of it ------------------------------------------------------------------------------------------
  const body = h('div', { class: 'sg' }), head = ui.head('Study guides', 'Notes or a topic become something you like to read, part by part, until it stays.');
  let drawnTeach = '', stage = '', opening = 0;
  /** To the shelf, a guide, its cheat sheet or the explaining. */
  async function enter(to) {
    const from = at;
    at = to;
    nudge = '';
    if (!to || (from?.id && from.id !== to.id)) call('shut');
    if (!to) guide = null;
    else if (to.id && (guide?.id !== to.id || !to.teach)) {
      const next = await attempt(() => call('guide', to.id));
      if (at !== to) return;
      if (!next?.parts) return enter(null);
      guide = next;
    }
    await draw();
    if (at !== to) return;
    if (el.isConnected) return settle(to, from);
    // The page is only being opened, and starts at its head. They may have gone somewhere else before it was there.
    clearInterval(opening);
    opening = setInterval(() => el.isConnected && (clearInterval(opening), setTimeout(() => at === to && settle(to, from), 30)), 16);
  }
  /** Where the reading goes on, and what the way back is called. */
  function settle(to, from) {
    if (to || from) detail?.(!to ? null : { title: to.teach ? 'Explain it' : to.sheet ? `${guide.title}, cheat sheet` : guide.title, key: to.teach ? 'teach' : `${to.id}${to.sheet ? ' sheet' : ''}`, close: () => at && enter(null), open: () => enter(to) });
    page()?.scrollTo?.(0, 0);
    if (to?.id && !to.sheet && !to.teach) {
      const go2 = to.part || (guide.here !== guide.parts[0]?.id && guide.seen ? guide.here : '');
      here = go2 || guide.parts[0]?.id || '';
      if (go2) jump(go2, false);
      else call('here', { guide: guide.id, part: here }), toc.update();
      watch();
      if (go2) return;
    }
    el.querySelector('h1')?.focus?.({ preventScroll: true });
    if (to?.teach) mouth.focus?.({ preventScroll: true });
    call('shown');
  }
  const wrong = () => state.trouble && ui.notice({ what: 'I couldn’t save your guides', means: state.trouble, acts: [/disk is full/.test(state.trouble) && button('Free up space', () => attempt(() => call('room'))), button('Try again', () => attempt(() => call('save')))].filter(Boolean) });
  const nameOf = (b) => b.getAttribute?.('aria-label') || b.textContent;
  async function draw() {
    if (!at?.id || at.sheet || at.teach) clearTimeout(late), eyes?.disconnect(), feet?.disconnect(), (toc = null);
    head.hidden = !!at;
    let list;
    if (at?.teach) list = state.teaching ? teaching(state.teaching) : [];
    else if (at?.sheet) list = await cheat().catch((e) => [ui.trouble({ what: 'I couldn’t lay out the sheet', details: e.message })]);
    else if (at) list = [reader()];
    else list = shelf(), ready();
    const was = document.activeElement, named = body.contains(was) && nameOf(was);
    body.replaceChildren(...[wrong(), ...list].filter(Boolean));
    if (at && !at.sheet && !at.teach) paint(), toc.update();
    // What had the keyboard has it again, or what now stands in its place.
    if (body.contains(was)) was !== document.activeElement && was.focus({ preventScroll: true });
    else if (named) [...body.querySelectorAll('button')].find((b) => nameOf(b) === named)?.focus({ preventScroll: true });
  }
  const keys = (e) => {
    if (!guide || !at || at.sheet || at.teach || e.ctrlKey || e.altKey || e.metaKey || e.target?.matches?.('input, textarea, select') || document.querySelector('dialog[open], .menu, .figure-large')) return;
    if (e.key === 'n' || e.key === 'p') e.preventDefault(), step(e.key === 'n' ? 1 : -1);
  };
  document.addEventListener?.('keydown', keys);

  let rev = -1;
  on(async (next) => {
    const before = state;
    state = next;
    if (next.show && JSON.stringify(next.show) !== JSON.stringify(before.show)) return follow(next.show);
    if (follows && !sheet && !at && next.making?.guide) return (follows = false), enter({ id: next.making.guide });
    if (at?.teach) {
      if (!next.teaching) return drawnTeach && ((drawnTeach = ''), enter(at.id ? { id: at.id } : null));
      const sig = JSON.stringify(next.teaching);
      if (sig !== drawnTeach) (drawnTeach = sig), await draw();
      return;
    }
    if (next.teaching && !before.teaching && at?.id && next.teaching.guide === at.id) return enter({ teach: true, id: at.id });
    if (at?.id) {
      const now = next.guides.find((g) => g.id === at.id);
      if (!now) return enter(null);
      if (now.rev !== rev || !!before.making !== !!next.making) (rev = now.rev), at.sheet || (await refresh());
      return;
    }
    want.value = words;
    await draw();
  });
  /** Bob has been asked for something that is to be seen here. */
  async function follow(show) {
    if (show.teach) (drawnTeach = JSON.stringify(state.teaching)), await enter({ teach: true, ...(show.id && { id: show.id }) });
    else if (at?.id === show.id && !at.sheet && !show.sheet && !at.teach) {
      await refresh();
      if (show.part) jump(show.part);
      call('shown');
    } else await enter({ id: show.id, ...(show.sheet && { sheet: true }), ...(show.part && { part: show.part }) });
  }

  el.replaceChildren(head, body);
  const [id, kind] = String(first || '').split(' ');
  if (state.show) await follow(state.show);
  else if (id && id !== 'teach' && state.guides.some((g) => g.id === id)) await enter({ id, ...(kind && { sheet: true }) });
  else if (state.teaching && state.teaching.stage !== 'done') await enter({ teach: true, ...(state.teaching.guide && { id: state.teaching.guide }) });
  else await draw();
  return () => {
    document.removeEventListener?.('keydown', keys);
    clearTimeout(late);
    clearInterval(opening);
    fitting?.disconnect();
    eyes?.disconnect();
    feet?.disconnect();
    call('shut');
  };
}
