// "Fill in a form": a PDF, a scan or a form in the browser, with what "About me" holds put into the boxes. What is sure is
// green and gets one yes for all of it; what is only guessed is yellow and gets a yes of its own. What is typed, the form
// and "About me" stay on this page: nothing of it goes into Home's history, its search or its messages.
import { ICONS } from '../icons.js';
import { desk, door, paper, plural, shut } from './desk.js';

const ACCEPT = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];
const ANSWER = 'own:Answer'; // typed into this form only
const quiet = { autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false' };
const GROUPS = [['Name', ['firstName', 'middleName', 'lastName', 'preferredName', 'fullName', 'birthDate']], ['How to reach you', ['email', 'phone', 'mobile']], ['Where you live', ['street', 'unit', 'city', 'region', 'postalCode', 'country']], ['Work', ['company', 'jobTitle']]];
const HINTS = { fullName: 'Only if it is not simply your first and last name.', preferredName: 'What people call you.' };
const OWN = 'own:', named = (key) => key.slice(OWN.length);
const YOURS = 'Signatures, declarations and sending the form are always yours.';

export async function mount(el, { call, on, ui, ask: other, detail }) {
  const { h, icon, button, note } = ui, state = await call('enter'), { session, labels, hints, maximum } = state;
  let gone = false, form = null, entries = new Map(), halt = null, sheet = null, larger = false, both = false, turn = 0;
  const ask = (name, data = {}) => call(name, { session, ...data }), sign = (name) => icon(...ICONS[name]);
  const page = desk(el, ui, { title: 'Fill in a form', text: 'I put in what I know about you. You look at every answer before it goes anywhere.', steps: ['Open the form', 'Look at the answers', 'Save it or fill it in'],
    stop: () => (halt || (() => ask('discard')))().catch(() => {}) });
  const work = async (label, fn) => {
    const mine = turn, got = await page.work(label, fn);
    return gone || mine !== turn ? undefined : got;
  };
  const discard = () => ask('discard').catch(() => {});

  // --- the start ----------------------------------------------------------------------------------------------------
  function home() {
    form = null;
    entries = new Map();
    shut();
    detail?.(null);
    const drop = door(ui, 'paperwork', { ask: other, over: el, done: () => open('given'), accept: ACCEPT, title: 'Drop a form here', text: 'A PDF, a scan or a photo. You get a filled PDF, and the original stays as it is.', choose: 'Choose a file' });
    drop.classList.add('dk-wide');
    drop.dataset.guide = 'open'; // the place a guide points at
    const known = Object.keys(state.values || {}).length, many = state.values ? plural(known, 'answer') + ', ready for every form.' : 'What I put into every form for you.';
    const art = h('div', { class: 'dk-mini' }, ...[['', 40], ['on', 78], ['', 34], ['on', 62], ['see', 50]].map(([k, w]) => { const i = h('i', { class: k }); i.style.width = w + '%'; return i; }));
    page.show({ at: 1 }, drop,
      ui.group('', ui.row({ mark: sign('globe'), title: 'A form on a website', sub: 'Open the form in your browser, then click here.', acts: [button('Read it from my browser', () => open('web'))] }),
        ui.row({ mark: sign('shield'), title: 'About me', sub: !state.available ? 'Windows doesn’t offer encrypted storage here, so I can’t keep anything. You can still type each answer once.' : state.hasCard ? many : 'Tell me your name and address once, and I put them into every form.',
          acts: [(state.available || state.hasCard) && button(state.hasCard ? 'Look at it' : 'Tell me', about, state.hasCard ? '' : 'main')].filter(Boolean) })),
      note(`What I know about you stays encrypted on this PC. ${YOURS}`, 'safe'),
      ui.example({ art, title: 'A club registration', text: 'See how a filled form looks before you try your own.', open: example }));
  }
  async function open(from) {
    turn++;
    const web = from === 'web', got = await work(web ? 'Looking for boxes in your browser…' : 'Reading the form on this PC…', () => ask(from));
    if (!got) return gone || form || page.body.childElementCount ? undefined : home();
    start(got);
  }

  // --- about me ------------------------------------------------------------------------------------------------------
  async function about() {
    const got = await work('Opening what I know about you…', async () => { try { return { values: await ask('details') }; } catch (e) { return { values: {}, error: e.message }; } });
    if (got) aboutForm(got.values, got.error);
  }
  function aboutForm(values, error) {
    const boxes = new Map(), had = { ...values }, own = h('div', { class: 'k-fields' }), wrong = h('p', { class: 'dk-wrong', role: 'alert' });
    const put = (key, label, wide) => {
      const box = ui.input({ ...quiet, type: 'text', maxlength: maximum, value: values[key] || '', oninput: () => { line.wrong(''); changed(); } }), line = ui.field(label, box, hints[key] || HINTS[key]);
      line.classList.toggle('k-whole', !!wide);
      boxes.set(key, { box, line });
      return line;
    };
    const now = () => Object.fromEntries([...boxes].map(([key, { box }]) => [key, box.value.trim() || null]).filter(([key, v]) => (had[key] || null) !== v));
    const save = button('Save', store, 'main'), changed = () => (save.disabled = !Object.keys(now()).length);
    const extra = (key) => {
      const line = put(key, named(key));
      own.append(line);
      return line;
    };
    async function store() {
      const got = await ask('about', { values: now(), confirmed: true });
      if (gone) return;
      if (got.wrong) return boxes.get(got.wrong.key)?.line.wrong(got.wrong.message);
      state.values = got.values;
      state.hasCard = !!Object.keys(got.values).length;
      home();
      page.say(state.hasCard ? 'Kept. I put this into every form from now on.' : 'Nothing is kept about you now.', 'good');
    }
    const name = ui.input({ ...quiet, maxlength: 40, placeholder: 'Emergency contact', 'aria-label': 'Name of a new field', onkeydown: (e) => e.key === 'Enter' && (e.preventDefault(), add()) });
    async function add() {
      wrong.textContent = '';
      if (!name.value.trim()) return name.focus();
      try {
        const key = await ask('name', { name: name.value });
        name.value = '';
        (boxes.get(key) || (extra(key), boxes.get(key))).box.focus();
      } catch (e) { wrong.textContent = e.message; name.focus(); }
    }
    const wipe = () => ui.dialog({ title: 'Delete all of this?', text: 'Everything I know about you for forms is deleted from this PC. Forms you already saved stay as they are.',
      acts: (close) => ui.acts({ other: button('Keep it', () => close()), main: button('Delete all of it', async () => { await ask('clear', { confirmed: true }); close(); Object.assign(state, { hasCard: false, values: {} }); if (!gone) home(), page.say('Everything about you is deleted.', 'good'); }, 'danger') }) });
    page.show({ title: 'About me', text: 'Fill in what you like and leave the rest empty. I use it only for forms, and only after you have looked.', act: ui.acts({ quiet: button('Back', home, 'quiet'), main: save }) },
      error && note(error, 'bad'), ...GROUPS.map(([title, keys]) => ui.section(title, {}, h('div', { class: 'card k-free' }, h('div', { class: 'k-fields' }, ...keys.map((k) => put(k, labels[k])))))),
      ui.section('Fields of your own', { text: 'For what your forms keep asking, such as an emergency contact or a school.' }, h('div', { class: 'card k-free' }, own, h('div', { class: 'pw-add' }, name, button('Add this field', add)), wrong)),
      note('Kept encrypted for your Windows account. I refuse passwords and the numbers of cards, accounts and IDs.', 'safe'), state.hasCard && h('div', { class: 'dk-foot' }, ui.acts({ away: button('Delete all of it', wipe, 'quiet') })));
    Object.keys(values).filter((k) => k.startsWith(OWN)).forEach(extra);
    changed();
    detail?.({ title: 'About me', key: 'about', close: home });
  }

  // --- the form ------------------------------------------------------------------------------------------------------
  /** What stands in a box, and how sure it is: '' nothing, 'sure' and 'guess' from About me, 'ok' they said yes to it. */
  function start(got) {
    form = got;
    larger = both = false;
    entries = new Map(form.fields.filter((f) => !f.blocked).map((f) => {
      const value = f.kind === 'checkbox' ? false : f.value || form.values[f.key] || '';
      return [f.id, { f, key: f.key || f.own || ANSWER, value, is: !value ? '' : f.guess ? 'guess' : 'sure' }];
    }));
    review();
  }
  const all = (is) => [...entries.values()].filter((e) => e.is === is), done = () => all('ok');
  function review() {
    const { fields, web } = form, mine = fields.filter((f) => f.blocked), top = h('div', {}), act = h('div', {}), list = h('div', { class: 'dk-scroll' });
    detail?.({ title: form.web ? form.site || 'Web form' : form.name, key: 'form', close: leaveForm });
    const rows = new Map([...entries.values()].map((e) => [e.f.id, row(e)]));
    list.append(...rows.values().map((r) => r.el), ...(mine.length ? [h('div', { class: 'pw-yours' }, h('b', {}, 'Yours to fill in'), h('p', {}, mine.map((f) => f.label).filter((x) => x !== 'Unlabelled box').join(', ') || plural(mine.length, 'box', 'boxes')))] : []));
    const side = h('aside', { class: 'dk-side pw-side', 'aria-label': 'The answers' }, h('header', {}, h('h2', {}, 'The answers'), unclear()), list);
    if (!web) draw(rows);
    page.show({ at: 2, text: web ? `What I found on ${form.site || 'the page in your browser'}.` : form.name, act }, top, h('div', { class: `dk-stage ${web ? 'dk-alone' : 'pw-stage'}`, 'data-guide': 'review' }, web ? null : sheet, side),
      note(web ? `A website can read an answer as soon as it is in its box, even before you send anything. ${YOURS}` : `The PDF you save shows these answers to everybody who opens it. ${YOURS}`, 'tip'));
    if (!entries.size) return top.replaceChildren(note(fields.length ? 'All of these boxes are yours to fill in, such as a signature or a number that I never handle.' : 'I found no boxes on it. A sharper scan, or a PDF with real form fields, works better.', 'wait')), act.replaceChildren(button('Another form', leaveForm, 'quiet'));
    refresh();

    function refresh() {
      const sure = all('sure').length, guess = all('guess').length, ok = done().length;
      const say = sure ? `I am sure of ${plural(sure, 'answer')}.${guess ? ` ${guess === 1 ? 'One more is' : `${guess} more are`} only a guess, in yellow.` : ''}` : guess ? `${guess === 1 ? 'One answer is' : `${guess} answers are`} only a guess, in yellow. Look at ${guess === 1 ? 'it' : 'each of them'}.` : ok ? `${plural(ok, 'answer')} ready.` : 'I don’t know any of these answers yet. Type them in once, and I can keep them for next time.';
      top.replaceChildren(h('div', { class: 'pw-top' }, h('p', { class: 'dk-gist', role: 'status' }, say), sure > 0 && button('All of these are right', () => { for (const e of all('sure')) e.is = 'ok', rows.get(e.f.id).draw(); refresh(); }, 'flow')));
      const save = button(!ok ? (web ? 'Fill them in' : 'Save a copy') : web ? `Fill in ${plural(ok, 'answer')}` : `Save with ${plural(ok, 'answer')}`, web ? ready : store, sure ? '' : 'flow');
      save.disabled = !ok;
      act.replaceChildren(ui.acts({ quiet: button('Another form', leaveForm, 'quiet'), main: save }));
      for (const e of entries.values()) sheet?.fill?.(e);
    }
    function row(e) {
      const { f } = e, how = h('span', { class: 'pw-how' }), yes = h('button', { class: 'btn pw-yes', onclick: () => { e.is = 'ok'; draw1(); refresh(); (rows.get([...entries.values()].find((x) => x.is === 'guess')?.f.id)?.box || box).focus({ preventScroll: true }); } }, 'That’s right');
      const box = f.kind === 'checkbox' ? h('input', { type: 'checkbox', onchange: () => { e.value = box.checked; e.is = box.checked ? 'ok' : ''; draw1(); refresh(); } }) :
        ui.input({ ...quiet, type: 'text', maxlength: maximum, value: e.value, list: Object.keys(form.values).length ? 'pw-known' : null, placeholder: 'Leave it empty', oninput: () => { type(); } });
      function type() {
        e.value = box.value;
        e.is = box.value.trim() ? 'ok' : '';
        e.typed = true;
        // One of their own answers, chosen for another box, stays what it is; everything else is new for this one.
        e.key = Object.entries(form.values).find(([, v]) => v === box.value.trim())?.[0] || f.key || f.own || ANSWER;
        draw1();
        refresh();
      }
      const line = h('div', { class: 'pw-row', 'data-row': f.id, onfocusin: () => sheet?.at?.(f.id) }, f.kind === 'checkbox' ? h('label', { class: 'dk-tick' }, box, h('span', { dir: 'auto' }, f.label)) : h('label', {}, h('b', { dir: 'auto' }, f.label), box), h('div', { class: 'pw-foot' }, how, yes));
      function draw1() {
        line.dataset.is = e.is;
        yes.hidden = e.is !== 'guess';
        how.replaceChildren(e.is === 'ok' ? h('i', {}, sign('check'), e.typed || f.kind === 'checkbox' ? 'Yours' : 'Right') : e.is === 'sure' ? `From About me${labels[e.key] && labels[e.key] !== f.label ? `: ${labels[e.key].toLowerCase()}` : ''}` : e.is === 'guess' ? `A guess${labels[e.key] ? `: ${labels[e.key].toLowerCase()}` : ''}` : '');
        line.querySelector('.pw-foot').hidden = !e.is;
        if (box.type !== 'checkbox' && box.value !== e.value) box.value = e.value;
      }
      draw1();
      return { el: line, draw: draw1, box };
    }
    review.rows = rows;
    review.refresh = refresh;
    const known = h('datalist', { id: 'pw-known' }, ...[...new Set(Object.values(form.values))].map((v) => h('option', { value: v })));
    list.append(known);
  }
  /** The pages of the form with the answers in their boxes; beside them, on a wish, the empty ones. */
  function draw(rows) {
    const cells = new Map(), part = (n, of) => `${(100 * n) / of}%`;
    sheet = paper(ui, { title: '', label: 'The form with your answers in it' });
    sheet.leaf.className = 'pw-pages';
    const measure = document.createElement('canvas').getContext('2d');
    measure.font = '100px Arial';
    const one = (p, i, filled) => {
      const leaf = h('div', { class: 'pw-sheet' }, h('img', { src: p.image, alt: filled ? `Page ${i + 1} with your answers` : `Page ${i + 1} as it was`, draggable: 'false', loading: 'lazy' }));
      leaf.style.aspectRatio = `${p.width} / ${p.height}`;
      if (filled) for (const f of form.fields.filter((x) => x.page === i && !x.blocked)) {
        const cell = h('span', { class: 'pw-box', 'aria-hidden': 'true', onclick: () => { const r = rows.get(f.id); r?.box.focus({ preventScroll: true }); r?.el.scrollIntoView({ block: 'nearest' }); } });
        Object.assign(cell.style, { left: part(f.x, p.width), top: part(f.y, p.height), width: part(f.w, p.width), height: part(f.h, p.height) });
        cells.set(f.id, cell);
        leaf.append(cell);
      }
      return leaf;
    };
    const head = () => {
      const size = button(larger ? 'Whole page' : 'Larger', () => { larger = !larger; sheet.leaf.classList.toggle('pw-large', larger); head(); }, 'quiet');
      const compare = h('label', { class: 'pw-both' }, h('span', {}, 'Compare with the original'), ui.toggle(both, 'Compare with the original', (yes) => { both = yes; lay(); }));
      sheet.head(form.pages.length > 1 ? plural(form.pages.length, 'page') : 'The form', 'Click a box to change what is in it.', [compare, size]);
    };
    const filled = form.pages.map((p, i) => one(p, i, true));
    const lay = () => {
      sheet.leaf.classList.toggle('pw-two', both);
      sheet.leaf.replaceChildren(...filled.flatMap((x, i) => (both ? [one(form.pages[i], i, false), x] : [x])));
    };
    head();
    lay();
    sheet.leaf.classList.toggle('pw-large', larger);
    sheet.fill = ({ f, value, is }) => {
      const cell = cells.get(f.id), p = form.pages[f.page], text = value === true ? '✓' : value || '';
      if (!cell) return;
      cell.textContent = text;
      cell.dataset.is = is;
      if (text) cell.style.fontSize = `${(100 * Math.min(f.h * 0.64, (f.w * 94) / measure.measureText(text).width)) / p.width}cqi`;
    };
    let was = null;
    sheet.at = (n) => {
      cells.get(was)?.classList.remove('dk-at');
      cells.get(was = n)?.classList.add('dk-at');
      if (cells.get(n)) sheet.see(cells.get(n), false); // the page itself stays, or a press would miss its button
    };
  }
  const leaveForm = () => {
    const go = () => { discard(); home(); };
    if (form?.example || ![...entries.values()].some((e) => e.typed)) return go();
    ui.dialog({ title: 'Leave this form?', text: 'What you typed into it is gone then. What I know about you stays.', acts: (close) => ui.acts({ other: button('Stay here', () => close()), main: button('Leave it', () => { close(); go(); }, 'danger') }) });
  };

  // --- boxes whose name says too little --------------------------------------------------------------------------------
  function unclear() {
    if (!form.unclear || form.example) return null;
    return state.canAsk ? button('Ask about unclear boxes', askLabels, 'quiet') : null;
  }
  async function askLabels() {
    const omit = [...entries.values()].filter((e) => e.is === 'ok').map((e) => e.f.id), id = form.id, got = await work('Looking for unclear boxes…', () => ask('labels', { id, omit }));
    if (!got) return;
    const ticks = got.labels.map(() => h('input', { type: 'checkbox', checked: true }));
    ui.dialog({ title: 'Ask OpenAI what these boxes want?', text: 'Only the words below are sent: no answers, no picture of the form, no address of a page. It costs less than 1 cent.', body: h('div', { class: 'pw-labels' }, ...got.labels.map((s, i) => h('label', { class: 'dk-tick' }, ticks[i], s))),
      onclose: (sent) => sent !== true && ask('cancel', { token: got.token }).catch(() => {}),
      acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: button('Send these words', async () => {
        const selected = ticks.flatMap((b, i) => (b.checked ? [i] : []));
        if (!selected.length) return;
        close(true);
        halt = () => ask('cancel', { token: got.token });
        const list = await work('Asking what the boxes want…', () => ask('ask', { id, token: got.token, selected }));
        halt = null;
        if (!list) return;
        let n = 0;
        for (const { id: at, key } of list) {
          const e = entries.get(at);
          if (!e || e.is === 'ok' || !form.values[key]) continue;
          Object.assign(e, { key, value: form.values[key], is: 'guess' });
          review.rows.get(at).draw();
          n++;
        }
        form.unclear = 0;
        el.querySelector('.pw-side > header .btn')?.remove();
        review.refresh();
        page.say(n ? `${plural(n, 'more answer')} to look at, in yellow.` : 'That didn’t bring anything new. Type those answers yourself.', n ? 'good' : 'bad');
      }, 'main') }) });
  }

  // --- the end ---------------------------------------------------------------------------------------------------------
  const picks = () => done().map(({ f, key, value }) => ({ id: f.id, key: f.kind === 'checkbox' ? undefined : value === form.values[key] || key !== f.key || key !== 'birthDate' || /^\d{4}-/.test(value) ? key : ANSWER, value: typeof value === 'string' ? value.trim() : value, confirmed: true }));
  async function store() {
    if (form.example) return page.say('This is only an example. Open a form of your own, and I save it.', 'bad');
    const got = await work('Writing your PDF…', async () => {
      const { token } = await ask('review', { id: form.id, picks: picks() });
      return ask('save', { id: form.id, token });
    });
    if (got) finish(got.reused ? `The same PDF was there already: ${got.name}.` : `Saved as ${got.name}.`, 'The original is as it was.', got.fresh);
  }
  function ready() {
    const list = done();
    ui.dialog({ title: `Fill in ${plural(list.length, 'answer')}?`, wide: true, text: `On ${form.site || 'the page in your browser'}. Keep that page open. I never send the form.`,
      body: h('dl', { class: 'pw-list' }, ...list.flatMap(({ f, value }) => [h('dt', { dir: 'auto' }, f.label), h('dd', { dir: 'auto' }, value === true ? 'Ticked' : value)])),
      acts: (close) => ui.acts({ other: button('Not yet', () => close()), main: button('Fill them in', async () => {
        close();
        const got = await work('Filling in your answers…', async () => {
          const { token } = await ask('review', { id: form.id, picks: picks() });
          return ask('fill', { id: form.id, token });
        });
        if (!got) return;
        if (got.error) return home(), page.say(got.error, 'bad');
        const bad = got.uncertain ? 'I can’t say for sure what is in the boxes now. Look at the page before you try again.' : got.skipped ? `${plural(got.skipped, 'box', 'boxes')} did not take an answer. Look at the page before you send it.` : 'Look at the page once more, then send it yourself.';
        finish(got.filled ? `${plural(got.filled, 'answer')} filled in.` : 'Nothing was filled in.', bad, got.fresh, !got.filled || got.uncertain);
      }, 'main') }) });
  }
  function finish(title, text, fresh = [], bad = false) {
    const mine = form.fields.filter((f) => f.blocked && f.label !== 'Unlabelled box').map((f) => f.label), web = form.web;
    const ticks = fresh.map(() => h('input', { type: 'checkbox', checked: true })), keep = h('div', {});
    if (fresh.length) keep.append(ui.section(fresh.length === 1 ? 'Keep this new answer for next time?' : `Keep these ${fresh.length} new answers for next time?`, { text: 'Then I put them into the next form for you. They go into About me, encrypted on this PC.' },
      h('div', { class: 'card k-free' }, h('div', { class: 'pw-labels' }, ...fresh.map((x, i) => h('label', { class: 'dk-tick' }, ticks[i], h('span', {}, h('b', {}, x.title), ` ${x.value}`, x.was && h('small', {}, `Instead of ${x.was}`))))),
        ui.acts({ quiet: button('No', () => keep.remove(), 'quiet'), main: button('Keep them', async () => {
          const keys = fresh.filter((_, i) => ticks[i].checked).map((x) => x.key);
          if (!keys.length) return keep.remove();
          const { kept } = await ask('keep', { keys, confirmed: true });
          Object.assign(state, { hasCard: true, values: null });
          keep.replaceChildren(note(`${plural(kept, 'answer')} kept. The next form gets ${kept === 1 ? 'it' : 'them'} by itself.`, 'good'));
        }, 'main') }))));
    page.show({ at: 3, text: form.web ? form.site : form.name, act: button('Another form', () => { discard(); home(); }, fresh.length ? '' : 'main') },
      h('section', { class: 'card k-free pw-done' }, note(title, bad ? 'wait' : 'good'), h('p', {}, text), mine.length > 0 && h('p', {}, h('b', {}, 'Still yours to fill in: '), `${mine.slice(0, 12).join(', ')}.`), !web && ui.acts({ quiet: button('Back to the answers', review, 'quiet') })), keep);
  }

  /** A made-up form with made-up answers. It never reaches his main part. */
  function example() {
    const canvas = Object.assign(document.createElement('canvas'), { width: 900, height: 1120 }), c = canvas.getContext('2d');
    c.fillStyle = 'white';
    c.fillRect(0, 0, 900, 1120);
    c.fillStyle = 'black';
    c.font = '600 38px Georgia';
    c.fillText('Riverside Rowing Club', 70, 110);
    c.font = '20px Arial';
    c.fillStyle = 'dimgray';
    c.fillText('Registration for the summer season. Please write clearly.', 70, 148);
    const boxes = [['First name', 'firstName', 70, 220, 360], ['Last name', 'lastName', 470, 220, 360], ['Street address', 'street', 70, 330, 760], ['Town', 'city', 70, 440, 480, true], ['Postal code', 'postalCode', 590, 440, 240], ['Email', 'email', 70, 550, 480], ['Phone', 'phone', 590, 550, 240], ['Emergency contact', '', 70, 660, 760], ['Which days suit you?', '', 70, 770, 760], ['Signature', '', 70, 960, 480]];
    c.lineWidth = 1.5;
    for (const [label,, x, y, w] of boxes) {
      c.fillStyle = 'dimgray';
      c.font = '18px Arial';
      c.fillText(label, x, y - 10);
      c.strokeStyle = 'darkgray';
      c.strokeRect(x, y, w, 50);
    }
    start({ id: 'example', example: true, name: 'Rowing club registration.pdf (example)', web: false, pages: [{ width: 900, height: 1120, image: canvas.toDataURL('image/png') }], derived: [], unclear: 0,
      values: { firstName: 'Alex', lastName: 'Morgan', street: '18 Willow Lane', city: 'Springfield', postalCode: '01101', email: 'alex@example.org', phone: '202-555-0112' },
      fields: boxes.map(([label, key, x, y, w, guess], i) => ({ id: i + 1, label, page: 0, kind: 'text', x, y, w, h: 50, key, own: '', guess: !!guess, blocked: label === 'Signature' ? 'Yours' : '' })) });
  }

  on((event) => {
    if (gone || !event.stopped) return;
    turn++;
    document.querySelector('dialog[open]')?.remove();
    home();
    page.say('Stopped. Look at the form in case something is in it already.', 'bad');
  });
  function leave() {
    if (gone) return;
    gone = true;
    shut();
    document.querySelector('dialog[open]')?.remove();
    el.replaceChildren();
    form = null;
    entries.clear();
    window.removeEventListener('pagehide', leave);
    call('leave', session).catch(() => {});
  }
  window.addEventListener('pagehide', leave);
  home();
  if (state.given) open('given');
  return leave;
}
