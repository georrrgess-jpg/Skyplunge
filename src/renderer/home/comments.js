// "Work through comments": one decision after another, with who said what, the sentence before and after, and the answer
// that goes under the comment. Beside it all of them, by what they ask for. In a PDF it is the list beside the text.
import { ICONS } from '../icons.js';
import { desk, differ, door, plural, price, short, shut } from './desk.js';

const GROUPS = [['question', 'Questions to you', 'A question to you'], ['opinion', 'Matters of opinion', 'A matter of opinion'], ['large', 'Clear, but larger', 'Clear, but larger'], ['small', 'Clear and small', 'Clear and small'], ['done', 'Done already', 'Done already'], ['praise', 'Praise', 'Praise']];
const day = (s) => { const d = s && new Date(s); return d && !Number.isNaN(+d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) : ''; };
const initials = (s) => s.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

export async function mount(el, { call, on, ui, ask: other, open, detail }) {
  const { h, icon, button, note } = ui, id = await call('enter'), ask = (name, data) => call(name, { id, data });
  const page = desk(el, ui, { title: 'Work through comments', text: 'Each comment with its sentence, before and after. Nothing changes without your yes.', steps: ['Choose the document', 'Decide', 'Save a copy'], stop: () => ask('stop') });
  let gone = false, state, at = '', card, side, foot, own = false, draft = {}, saved = null, text = null;
  const work = async (label, fn) => { const got = await page.work(label, fn); return gone ? undefined : got; };
  const arrow = (label, d, fn) => h('button', { class: 'icon-btn', 'aria-label': label, title: label, onclick: fn }, icon(d));
  const list = () => GROUPS.flatMap(([kind]) => state.session.list.filter((d) => d.kind === kind)), here = () => state.session.list.find((d) => d.id === at), pdf = () => state.session.kind === 'pdf';
  const change = (d) => d.after && d.after.some((s, i) => s !== d.before[i]);

  // --- choosing -------------------------------------------------------------------------------------------------------
  async function take(label, name, data) {
    const got = await work(label, () => ask(name, data));
    if (!got) return;
    state = got;
    saved = text = null;
    draft = {};
    own = false;
    if (!state.session) return setup();
    at = list()[0]?.id || '';
    await review();
    const w = await ask('wish', { done: true }).catch(() => null);
    if (w && w.action !== 'work') follow(w.action);
  }
  const drops = () => take('Reading the document…', 'given');
  function setup() {
    shut();
    detail?.(null);
    const link = ui.input({ placeholder: 'https://docs.google.com/document/d/…', 'aria-label': 'Address of the Google document', onkeydown: (e) => e.key === 'Enter' && fetchIt() }), fetchIt = () => (link.value.trim() ? take('Fetching it from Google…', 'google', { link: link.value }) : link.focus());
    const drop = door(ui, 'comments', { ask: other, done: drops, accept: ['.docx', '.pdf'], over: el, title: 'Drop the document here', text: 'A Word document (.docx) or a PDF with comments. Your file stays as it is.', choose: 'Choose a document' });
    drop.classList.add('dk-wide');
    const google = ui.card(ui.row({ mark: h('span', { class: 'mark' }, icon(...(ICONS.browserlink || ICONS.page))), title: 'From Google Docs', sub: 'Your browser downloads it as a Word file, and I go on from there.' }), h('div', { class: 'cm-link' }, link, button('Fetch it', fetchIt)));
    google.classList.add('cm-google');
    page.show({ at: 1 }, drop,
      state.word && ui.card(ui.row({ mark: h('span', { class: 'mark' }, icon(...ICONS.comments)), title: 'The one that is open in Word', sub: 'As you saved it last.', acts: [button('Take that one', () => take('Taking the document from Word…', 'live'))] })),
      google,
      note('I read it on this PC. Only when you let me sort the comments do they go to OpenAI, with their sentences.', 'safe'),
      ui.example({ art: h('div', { class: 'dk-mini' }, ...[['100%'], ['72%', 'see'], ['88%'], ['54%', 'on'], ['94%']].map(([w, k]) => h('i', { class: k, style: `width:${w}` }))), title: 'Two people read a guide for guests', text: 'Nine comments. In one place they want opposite things.', open: () => take('Opening the example…', 'sample') }));
  }
  const again = async () => { state = await ask('reset'); setup(); };

  // --- deciding ---------------------------------------------------------------------------------------------------------
  const tally = () => {
    const { list: all, settled } = state.session, n = all.reduce((k, d) => k + d.threads.length, 0), left = all.filter((d) => d.state === 'open' && d.kind !== 'praise').length;
    if (!n) return settled.length ? 'Every comment in here is resolved already.' : 'There are no comments in this document.';
    return left === all.length ? `${plural(n, 'open comment')}, ${plural(all.length, 'decision')}.` : left ? `${plural(left, 'decision')} to go.` : pdf() ? 'You have been through all of them.' : 'You have been through all of them. Save the copy now.';
  };
  async function review() {
    const { session, file } = state, n = session.list.length;
    card = h('section', { class: 'cm-card', 'aria-label': 'The comment' });
    side = h('aside', { class: 'dk-side cm-side' });
    foot = h('div', { class: 'cm-foot' });
    detail?.({ title: file?.name || 'The document', key: 'result', close: again, open: () => (state.session ? review() : setup()) });
    if (pdf() && !text) text = await ask('text', { from: 0, most: 1500 }).catch(() => null);
    if (gone) return;
    page.show({ at: 2, text: `${file.name}${session.settled.length ? `. ${plural(session.settled.length, 'comment')} in it ${session.settled.length === 1 ? 'was' : 'were'} resolved before.` : ''}`, act: button('Another document', again, 'quiet') },
      h('div', { class: 'cm-top' }, h('p', { class: 'dk-gist' }, tally()), foot), pdf() ? note('In a PDF I only read. The answers are for you to copy; the changes belong in the document it was made from.', 'tip') : session.fixed && note(session.fixed, 'tip'),
      n ? h('div', { class: 'dk-stage cm-stage' }, card, side) : ui.empty('Nothing to go through', session.settled.length ? 'All comments are marked as resolved. Reopen one in your document if it still matters.' : 'If there should be some, save the document once more and choose it again.', { mark: icon(...ICONS.comments) }));
    if (n) draw();
  }
  function draw() {
    el.querySelector('.dk-gist').textContent = tally();
    paint();
    aside();
    const { session } = state, yes = session.list.filter((d) => d.state === 'yes').length, small = session.small.length;
    foot.replaceChildren(ui.acts({
      other: [small > 0 && !pdf() && button(`Do all the small ones (${small})`, smalls), !session.sorted && (state.cloud ? button('Sort them all', sort, yes || pdf() ? '' : 'flow') : note('With your OpenAI key in Settings I sort them all and suggest an answer to each.', 'tip'))].filter(Boolean),
      main: yes && !pdf() ? button(`Save the copy with ${plural(yes, 'answer')}`, save, 'flow') : null,
    }));
  }
  function aside() {
    const { session } = state, all = list(), rows = [];
    for (const [kind, title] of GROUPS) {
      const own = all.filter((d) => d.kind === kind);
      if (!own.length) continue;
      const wide = !session.sorted && kind === 'large';
      rows.push(h('h3', { class: 'dk-cap' }, `${wide ? 'Not sorted yet' : title} · ${own.length}`), h('div', { role: 'list' }, ...own.map((d) => h('div', { role: 'listitem' }, h('button', { class: `dk-item cm-item ${d.state}`, 'aria-current': d.id === at && 'true', 'data-id': d.id, onclick: () => go(d.id, true) },
        h('b', {}, [...new Set(d.threads.map((t) => t.who))].join(', ')), d.state === 'open' ? (d.threads.length > 1 || d.clash ? h('i', { class: 'dk-tag' }, d.clash ? 'They disagree' : `${d.threads.length} together`) : '') : h('i', { class: `dk-tag ${d.state === 'yes' ? 'cm-yes' : ''}` }, d.state === 'yes' ? 'Yes' : 'Skipped'),
        h('span', {}, d.threads[0].text))))));
    }
    side.replaceChildren(h('header', {}, h('h2', {}, 'All comments')), h('div', { class: 'dk-scroll', role: 'region', 'aria-label': 'All comments', tabindex: '-1' }, ...rows));
    const now = side.querySelector('[aria-current]'), room = side.querySelector('.dk-scroll');
    if (now) { const a = now.getBoundingClientRect(), b = room.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) room.scrollTop += a.top - b.top - room.clientHeight / 3; }
  }
  function go(next, focus) {
    keep();
    at = next;
    own = false;
    draw();
    if (focus) card.querySelector('h2')?.focus({ preventScroll: true });
    if (innerWidth < 900) card.scrollIntoView({ block: 'nearest' });
  }
  function hop(d) { const all = list(), i = all.findIndex((x) => x.id === at); go(all[(i + d + all.length) % all.length].id, true); }
  /** To the next one that waits, else stay. */
  function onward() {
    const all = list(), i = all.findIndex((d) => d.id === at), rest = [...all.slice(i + 1), ...all.slice(0, i)].filter((d) => d.state === 'open');
    const next = rest.find((d) => d.kind !== 'praise') || rest[0];
    if (next) return go(next.id, true);
    own = false;
    draw();
    foot.querySelector('.btn')?.focus();
  }
  /** What stands on the card and is not decided yet survives a look at another one. */
  function keep() {
    const d = here();
    if (!d || !card.isConnected || !card.dataset.id || card.dataset.id !== at) return;
    const after = [...card.querySelectorAll('.cm-own')].map((b) => b.value), replies = Object.fromEntries([...card.querySelectorAll('.cm-reply')].map((b) => [b.dataset.id, b.value])), box = card.querySelector('.cm-done');
    draft[at] = { ...(after.length && { after }), replies, ...(box && { resolve: box.checked }), answer: card.querySelector('.cm-answer')?.value || '' };
  }

  function thread(t) {
    const say = (who, date, words, more) => h('div', { class: `cm-say ${more}` }, h('span', { class: 'cm-who', 'aria-hidden': 'true' }, initials(who)), h('div', {}, h('b', {}, who), h('small', {}, day(date)), h('p', {}, words)));
    return h('div', { class: 'cm-thread' }, say(t.who, t.date, t.text, ''), ...t.replies.map((r) => say(r.who, r.date, r.text, 'cm-under')));
  }
  const marked = (d, i) => differ(d.before[i], d.after[i]).map((p) => (p.was === 'old' ? h('del', { 'aria-label': `taken out: ${p.text}` }, p.text) : p.was === 'new' ? h('ins', { 'aria-label': `put in: ${p.text}` }, p.text) : p.text));
  const half = (d, i, was) => differ(d.before[i], d.after[i]).filter((p) => !p.was || p.was === was).map((p) => (p.was ? h(was === 'old' ? 'del' : 'ins', {}, p.text) : p.text));
  function pointed(d, s) { // the comment's own words, underlined in their sentence
    const w = d.threads.length === 1 && d.before.length === 1 ? d.threads[0].words : '', k = w && w !== s ? s.indexOf(w) : -1;
    return k < 0 ? [s] : [s.slice(0, k), h('mark', {}, w), s.slice(k + w.length)];
  }
  function passage(d) {
    const gonePart = d.threads.map((t) => t.gone).find(Boolean), [lead, tail] = d.around;
    if (!d.before.length) return h('div', { class: 'cm-paper' }, h('p', { class: 'cm-label' }, gonePart ? 'This passage has been deleted' : 'The passage'), h('p', {}, gonePart ? h('del', {}, gonePart) : 'This comment stands beside no text.'));
    const parts = (fn) => d.before.flatMap((s, i) => [i ? h('br', {}) : '', ...fn(s, i)]);
    return h('div', { class: 'cm-paper' }, lead && h('p', { class: 'cm-dim' }, lead),
      h('p', { class: 'cm-label' }, change(d) ? 'Before' : d.before.length > 1 ? 'The passage' : 'The sentence'), h('p', {}, ...parts((s, i) => (change(d) && !own ? half(d, i, 'old') : pointed(d, s)))),
      change(d) && !own && h('p', { class: 'cm-label' }, d.after.join('').trim() ? 'After' : 'After: it goes'), change(d) && !own && h('p', { class: 'cm-after' }, ...parts((_, i) => half(d, i, 'new'))),
      gonePart && h('p', { class: 'cm-dim' }, 'Deleted beside it: ', h('del', {}, short(gonePart, 200))), tail && h('p', { class: 'cm-dim' }, tail));
  }
  function paint() {
    const d = here();
    if (!d) return;
    const all = list(), i = all.findIndex((x) => x.id === at), mine = draft[at] || {}, said = GROUPS.find(([k]) => k === d.kind)[2], can = !pdf() && !state.session.fixed, name = d.kind === 'large' && !state.session.sorted && !change(d) ? 'Not sorted yet' : said;
    card.dataset.id = at;
    const grow = (b) => { b.style.height = 'auto'; b.style.height = `${Math.min(320, b.scrollHeight + 2)}px`; };
    const box = (props, value) => { const b = h('textarea', { class: 'input', rows: '1', ...props, oninput: () => grow(b) }); b.value = value; requestAnimationFrame(() => b.isConnected && grow(b)); return b; };
    const body = [
      h('div', { class: 'cm-threads' }, ...d.threads.map(thread)),
      d.clash && note(d.clash, 'tip'),
      passage(d),
      own && h('div', { class: 'cm-field' }, h('span', { class: 'cm-label' }, d.before.length > 1 ? 'Your words, paragraph by paragraph' : 'Your words'), ...d.before.map((s, k) => box({ class: 'input cm-own', 'aria-label': d.before.length > 1 ? `Your words, part ${k + 1}` : 'Your words' }, mine.after?.[k] ?? (d.after || d.before)[k]))),
      d.kind === 'question' && d.state === 'open' && !own && question(d, mine, box),
      ...(d.kind === 'question' && d.state === 'open' && !Object.values(mine.replies || d.replies).some(Boolean) && state.cloud ? [] : d.threads.map((t) => h('div', { class: 'cm-field' }, h('span', { class: 'cm-label' }, d.threads.length > 1 ? `My answer to ${t.who}` : 'My answer under the comment'), box({ class: 'input cm-reply', 'data-id': t.id, placeholder: 'No answer', 'aria-label': `My answer to ${t.who}` }, mine.replies?.[t.id] ?? d.replies[t.id] ?? '')))),
      can && h('label', { class: 'dk-tick' }, h('input', { type: 'checkbox', class: 'cm-done', checked: mine.resolve ?? d.resolve }), h('span', {}, 'Mark as resolved with my yes')),
    ];
    const keys = d.state === 'yes' ? [button('Take it back', () => set({ state: 'open' }, true))] : [
      can && button(own ? 'Yes, my words' : change(d) ? 'Yes' : d.kind === 'question' ? 'Answer it' : 'Yes, answer it', yes, 'main'), state.cloud && !d.wide && d.before.length && !own && d.kind !== 'praise' && d.kind !== 'done' && button(change(d) ? 'Other version' : 'Suggest a version', () => version(d)),
      d.before.length && !d.wide && can && button(own ? 'Back' : 'My own words', () => { keep(); own = !own; paint(); card.querySelector('.cm-own')?.focus(); }), pdf() && button('Copy my answer', copy, 'main'), button(pdf() ? 'Next' : 'Skip', () => set({ state: 'skip' }))];
    card.replaceChildren(h('header', {}, h('div', { class: 'grow' }, h('h2', { tabindex: '-1' }, name), h('small', {}, [`${i + 1} of ${all.length}`, d.page && `page ${d.page}`, d.state === 'yes' ? 'you said yes' : d.state === 'skip' ? 'skipped' : ''].filter(Boolean).join(' · '))), arrow('Previous comment', 'M14.5 6l-6 6 6 6', () => hop(-1)), arrow('Next comment', 'M9.5 6l6 6-6 6', () => hop(1))),
      h('div', { class: 'cm-body' }, ...body.filter(Boolean), pdf() && text && beside(d)), h('div', { class: 'cm-keys' }, ...keys.filter(Boolean)));
  }
  /** One question at a time, and he waits for the answer. */
  function question(d, mine, box) {
    const b = box({ class: 'input cm-answer', placeholder: 'Your answer, in a few words', 'aria-label': 'Your answer' }, mine.answer || '');
    return h('div', { class: 'cm-ask' }, h('p', {}, d.threads.some((t) => t.text.trim() === d.ask) ? 'What do you want to answer?' : d.ask), h('div', {}, b, state.cloud && button('Write it for me', () => (b.value.trim() ? version(d, b.value) : b.focus()))));
  }
  /** The page of the PDF around the passage. */
  function beside(d) {
    const word = d.threads[0].words, near = text.rows.filter((r) => r.page === (d.page || 1));
    return h('details', { class: 'k-fold', open: true }, h('summary', {}, h('span', {}, `The text on page ${d.page || 1}`)), h('div', { class: 'cm-paper cm-page' }, ...near.map((r) => { const k = d.before.length ? r.text.indexOf(d.before[0]) : -1; return h('p', {}, ...(k < 0 ? [r.text] : [r.text.slice(0, k), h('mark', {}, d.before[0]), r.text.slice(k + d.before[0].length)])); }), !near.length && h('p', {}, word || 'There is no text on this page that I can read.')));
  }

  const values = () => { keep(); const m = draft[at] || {}; return { ...(own && m.after && { after: m.after }), replies: m.replies, ...(m.resolve !== undefined && { resolve: m.resolve }) }; };
  async function set(how, stay) {
    keep();
    const got = await work('One moment…', () => ask('decide', { id: at, ...how }));
    if (!got) return false;
    state = got;
    saved = null;
    stay ? draw() : onward();
    return true;
  }
  async function yes() {
    const d = here(), v = values(), typed = card.querySelector('.cm-answer')?.value.trim();
    // Without a sentence of mine the answer itself goes under the comment.
    if (typed && !Object.values(v.replies || {}).some((s) => s.trim())) v.replies = Object.fromEntries(d.threads.map((t) => [t.id, typed]));
    if (!change(d) && !own && !Object.values(v.replies || d.replies).some((s) => s.trim()) && !(v.resolve ?? d.resolve)) return page.say('There is no change, no answer and nothing to resolve yet. Write a few words, or skip it.', 'bad');
    const key = at;
    if (await set({ ...v, state: 'yes' })) delete draft[key];
  }
  async function version(d, answer) {
    keep();
    const got = await work(answer ? 'Putting your answer into words…' : 'Looking for another version…', () => ask('other', { id: d.id, answer, now: d.after || [] }));
    if (!got) return;
    state = got;
    delete draft[at];
    own = false;
    draw();
    page.say(`Here is a version. That cost ${price(got.cost)}.`, 'good');
  }
  async function copy() {
    const words = [...card.querySelectorAll('.cm-reply')].map((b) => b.value.trim()).filter(Boolean).join('\n');
    if (!words) return page.say('There is no answer to copy yet.', 'bad');
    try { await navigator.clipboard.writeText(words); ui.toast('Copied.'); } catch { page.say('I couldn’t copy it. Mark the words and press Ctrl+C.', 'bad'); }
  }

  // --- all at once -------------------------------------------------------------------------------------------------------
  function smalls() {
    keep();
    shut();
    const all = state.session.small.map((x) => state.session.list.find((d) => d.id === x));
    if (!all.length) return page.say('There are no small ones left.', 'good');
    ui.dialog({ title: all.length === 1 ? 'Do this one?' : `Do these ${all.length}?`, wide: true, text: 'Each is a tracked change in the copy, with a short answer, and marked as resolved. You can take all of them back in one go.',
      body: h('div', { class: 'dk-scroll cm-all' }, ...all.map((d) => h('div', { class: 'cm-line' }, h('small', {}, `${d.threads.map((t) => t.who).join(', ')}: ${short(d.threads[0].text, 110)}`), h('p', {}, ...d.before.flatMap((_, i) => marked(d, i)))))),
      acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: button(all.length === 1 ? 'Yes, do it' : 'Yes, do them all', async () => {
        close();
        const got = await work('One moment…', () => ask('all', { ids: all.map((d) => d.id) }));
        if (!got) return;
        state = got;
        own = false;
        for (const x of got.done) delete draft[x];
        at = list().find((d) => d.state === 'open' && d.kind !== 'praise')?.id || at;
        draw();
        ui.toast(`${plural(got.done.length, 'small one')} done.`, ['Undo', async () => { const back = await work('One moment…', () => ask('back', { ids: got.done })); if (back) { state = back; draw(); } }]);
      }, 'main') }) });
  }
  async function sort() {
    keep();
    shut();
    const got = await work('Getting the comments ready…', () => ask('preview'));
    if (!got) return;
    ui.dialog({ title: `Sort ${plural(got.groups.length, 'comment')}?`, wide: true, text: `The comments and the sentences they belong to go to OpenAI, without names and without the rest of the document. It costs ${price(got.price)}.${got.left ? ` ${plural(got.left, 'passage')} with something private in it ${got.left === 1 ? 'stays' : 'stay'} here.` : ''}${got.more ? ` The other ${got.more} come after that.` : ''}`,
      body: h('div', { class: 'dk-scroll cm-all' }, ...got.groups.map((g) => h('div', { class: 'cm-line' }, h('small', {}, short(g.passage || 'no text', 160)), h('p', {}, g.says.map((s) => short(s, 200)).join(' / '))))),
      acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: button('Send and sort', async () => {
        close();
        const back = await work('Sorting the comments…', () => ask('sort'));
        if (!back) return;
        state = back;
        draft = {};
        at = list().find((d) => d.state === 'open')?.id || list()[0].id;
        draw();
        page.say(`Sorted. That cost ${price(back.cost)}.`, 'good');
      }, 'main') }) });
  }

  // --- the copy -------------------------------------------------------------------------------------------------------------
  function save() {
    keep();
    shut();
    const all = state.session.list.filter((d) => d.state === 'yes'), open = state.session.list.filter((d) => d.state !== 'yes' && d.kind !== 'praise').length, edits = all.filter(change).length, box = ui.input({ value: state.author || 'Bob', maxlength: '60' });
    ui.dialog({ title: 'Save a copy', text: `${edits ? `${plural(edits, 'tracked change')} and the` : 'The'} answers go into a copy.${open ? ` ${plural(open, 'comment')} ${open === 1 ? 'is' : 'are'} still open and ${open === 1 ? 'stays' : 'stay'} open in it.` : ''}`, body: ui.labelled('Name on the changes and answers', box, 'Your name, if the others should see them as yours.'), first: box,
      acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: button('Choose where', async () => {
        const name = box.value;
        close();
        const got = await work('Writing the copy and reading it again…', () => ask('save', { name }));
        if (!got) return;
        saved = got;
        state.author = name.trim() || 'Bob';
        ending();
      }, 'main') }) });
  }
  function ending() {
    const { open } = saved, back = button('Back to the comments', () => review());
    page.show({ at: 3, text: state.file.name, act: button('Another document', again, 'quiet') },
      ui.card(h('div', { class: 'dk-found' }, h('h2', {}, `Saved as ${saved.name}`), h('p', {}, `${plural(saved.changes, 'tracked change')}, ${plural(saved.replies, 'answer')}, ${saved.resolved ? `${plural(saved.resolved, 'comment')} marked as resolved` : 'nothing marked as resolved'}. I checked the copy: reject all changes and you have your old text back.${state.file.google ? ' To go on in Google Docs, open the copy there with File, Open, Upload. The document online has not changed.' : ''}`), ui.acts({ other: back, main: button('Show it', () => ask('show').catch((e) => page.say(e.message, 'bad')), 'main') }))),
      open.length ? ui.card(h('h2', { class: 'cm-still' }, open.length === 1 ? 'One is still open' : `${open.length} are still open`), h('div', { role: 'list', class: 'cm-open' }, ...open.map((o) => h('div', { role: 'listitem' }, h('button', { class: 'dk-item', onclick: () => { at = o.id; review(); } }, h('b', {}, o.who), h('i', { class: 'dk-tag' }, o.skipped ? 'Skipped' : GROUPS.find(([k]) => k === o.kind)[2]), h('span', {}, o.text)))))) : note('Nothing is open anymore.', 'safe'));
  }

  // --- what was said ----------------------------------------------------------------------------------------------------------
  function follow(action) {
    if (!state.session?.list.length) return;
    if (!card?.isConnected) review();
    const does = { small: () => (pdf() ? page.say('In a PDF I only read the comments.', 'bad') : smalls()), skip: () => set({ state: 'skip' }), next: () => hop(1), back: () => hop(-1), yes, other: () => version(here()), save: () => (state.session.list.some((d) => d.state === 'yes') ? save() : page.say('Say yes to a comment first. Then there is something to save.', 'bad')), sort };
    does[action]?.();
  }
  on(async (event) => {
    if (gone) return;
    if (event.expired) {
      shut();
      state = {};
      return void page.show({ text: '' }, ui.empty('Your account was changed', 'Open this page again to go on.', { mark: icon(...ICONS.comments) }));
    }
    if (event.progress) page.tell(event.progress);
    if (page.busy || document.querySelector('dialog[open]')) return;
    if (event.wish) { state = await ask('view'); begin(); } else if (event.intent && state.session) follow(event.intent.action);
  });
  function begin() { if (state.wish?.live) take('Taking the document from Word…', 'live'); }
  const leave = () => {
    if (gone) return;
    gone = true;
    shut();
    document.querySelector('dialog[open]')?.remove(); // nothing private stays on the screen
    el.replaceChildren();
    call('leave', id).catch(() => {});
  };
  try {
    state = await ask('view');
    setup();
    if (state.given) drops();
    else if (state.wish) begin();
    else if (open === 'sample') take('Opening the example…', 'sample');
  } catch (e) { leave(); throw e; }
  return leave;
}
