// "Compare two versions": two files beside each other, one sentence on what the changes come to, and a decision for each
// change with a click on the change itself. The page owns no paths; what is decided is only written into a new copy.
import { ICONS } from '../icons.js';
import { bubble, desk, door, mark, paper, plural, price, roam, short, shut } from './desk.js';

const ACCEPT = ['.docx', '.pdf', '.txt', '.md', '.markdown', '.rtf', '.xlsx', '.csv', '.tsv', '.png', '.jpg', '.jpeg', '.webp', '.tif', '.tiff', '.bmp'];
const BATCH = 220; // rows of a long comparison that are drawn at a time
const day = (time) => new Date(time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export async function mount(el, { call, on, ui, ask: other, open, detail }) {
  const { h, icon, button, note } = ui, id = await call('enter'), ask = (name, data) => call(name, { id, data });
  const page = desk(el, ui, { title: 'Compare two versions', text: 'Every change between two files: words, amounts, dates, deadlines, and what was only moved.', steps: ['Choose the two files', 'Go through the changes', 'Save or answer'], stop: () => ask('stop').catch(() => {}) });
  let gone = false, state, report, omit = new Set(), told = new Map(), at = 0, mode = 'all', view = null, sheet;
  const name = (file) => file?.name || '';
  const work = async (label, fn) => {
    const got = await page.work(label, fn);
    return gone ? undefined : got;
  };

  // --- the two files ------------------------------------------------------------------------------------------------
  const taken = (got) => {
    if (!got) return;
    state = got;
    state.files.every(Boolean) ? compare() : setup();
  };
  const drops = async () => taken(await work('Opening your files…', () => ask('given')));
  const choose = async (side) => taken(await work('Choosing files…', () => ask('choose', { side })));
  async function sample() {
    const got = await work('Opening the example…', () => ask('sample'));
    if (got) state = got, compare();
  }
  function setup() {
    report = null;
    shut();
    detail?.(null);
    const [mine, theirs] = state.files, take = { ask: other, done: drops, accept: ACCEPT };
    const have = (file, side) => ui.group(side ? 'Theirs, the newer one' : 'Yours, the earlier one', ui.row({ mark: ui.kind(file.name, icon(...ICONS.page)), title: file.name, sub: [file.folder, day(file.time)].filter(Boolean).join(' · '), acts: [button('Choose another', () => choose(side), 'quiet')] }));
    if (!mine && !theirs) {
      const drop = door(ui, 'changes', { ...take, many: true, over: el, title: 'Drop both files here', text: 'Word, PDF, text, Excel, CSV, scans and photos. The older one counts as yours.', choose: 'Choose the two files' });
      drop.classList.add('dk-wide');
      const art = h('div', { class: 'dk-mini' }, ...[['', 84], ['off', 40], ['on', 52], ['', 76], ['', 60]].map(([k, w]) => { const i = h('i', { class: k }); i.style.width = w + '%'; return i; }));
      return page.show({ at: 1 }, drop, note('I compare them on this PC. Nothing is sent, and it costs nothing.', 'safe'),
        ui.example({ art, title: 'What changed in this lease?', text: 'See how two versions of a lease look side by side.', open: sample }),
        ui.section('Only got the new one?', { text: 'Choose it, and I look for the older one: in your folders, or in the mails it came with.' }, ui.card(ui.acts({ other: button('Choose the new version', () => choose(1)) }))));
    }
    const ways = !mine && [state.library && button('Look in my folders', () => lookup('folders')), state.mail && button('Look in my mail', () => lookup('threads'))].filter(Boolean);
    page.show({ at: 1, act: button('Start over', async () => { state = await ask('reset'); setup(); }, 'quiet') },
      mine ? have(mine, 0) : theirs && have(theirs, 1),
      ui.section(mine ? 'And the newer version?' : 'And the earlier version?', {}, door(ui, 'changes', { ...take, over: el, title: mine ? 'Drop the version they sent' : 'Drop the version you had', text: 'I compare the two at once.' }),
        ways?.length ? h('div', { class: 'dk-foot' }, ui.acts({ other: ways })) : null));
  }
  async function lookup(action, of) {
    const mail = action === 'threads', list = await work(mail ? 'Looking through your conversations…' : action === 'folders' ? 'Looking in your folders…' : 'Looking into this conversation…', () => ask(action, { id: of }));
    if (!list) return;
    if (!list.length) return page.say(mail ? 'I see no conversations yet. Open your mail in my window once, then look again.' : action === 'folders' ? 'I found no older file of that name in your folders.' : 'There is no older attachment in this conversation that I could compare.', 'bad');
    ui.dialog({ title: mail ? 'Which conversation?' : 'Which one is the earlier version?', text: mail ? 'I look for the attachment in the one you choose.' : 'The newest first.',
      body: h('div', { class: 'dk-scroll' }, ...list.slice(0, 60).map((x) => h('button', { class: 'dk-item', onclick: (e) => {
        e.currentTarget.closest('dialog').querySelector('.acts .btn').click();
        mail ? lookup('attachments', x.id) : select(x.id);
      } }, h('b', {}, x.name), h('span', {}, [x.folder, day(x.time)].filter(Boolean).join(' · '))))), acts: (close) => ui.acts({ other: button('Cancel', () => close()) }) });
  }
  async function select(option) {
    const got = await work('Opening the earlier version…', () => ask('select', { id: option }));
    if (got) state = got, compare();
  }

  // --- what changed -------------------------------------------------------------------------------------------------
  async function compare(key) {
    const got = await work('Reading both files…', () => ask('compare', { key, id: report?.id }));
    if (!got) return;
    report = got;
    omit = new Set();
    told = new Map();
    at = 0;
    mode = 'all';
    review();
  }
  const change = (n) => report.changes[n - 1];
  const decided = () => ({ id: report.id, omit: [...omit] });
  const shown = () => report.changes.filter((c) => mode === 'all' || (mode === 'doubt' ? c.doubt : mode === 'yours' ? omit.has(c.n) : c.kind === mode));

  function review() {
    const { changes, warnings, keys, key, gist } = report, [mine, theirs] = state.files;
    const files = button('Other files', async () => { state = await ask('reset'); setup(); }, 'quiet'), text = `${name(mine)} is yours, ${name(theirs)} is theirs.`;
    const over = h('p', { class: 'dk-gist' }, gist || (changes.length ? plural(changes.length, 'change') + ', none of them in amounts, dates or meaning.' : 'The two say the same.'));
    sheet = paper(ui, { title: '', label: 'Both versions', wide: true });
    detail?.({ title: 'What changed', key: 'result', close: setup, open: () => (report ? review() : setup()) });
    if (!changes.length) {
      page.show({ at: 2, text, act: files }, over, note('I compared every word that I could read. The look of the page can still differ.', 'good'), ...warnings.map((w) => note(w, 'tip')));
      return;
    }
    const wide = () => el.clientWidth > 760;
    view ||= wide() ? 'pair' : 'one';
    const list = h('div', { class: 'dk-scroll', role: 'list', 'aria-label': 'All changes' }), kinds = [...new Map(changes.map((c) => [c.kind, c.label]))], sum = h('p', { class: 'note' });
    const pick = ui.select('Which changes', [['all', 'All changes'], ...(kinds.length > 1 ? kinds : []), ...(changes.some((c) => c.doubt) ? [['doubt', 'Hard to read']] : []), ['yours', 'Kept as mine']], mode, (v) => { mode = v; draw(); });
    const side = h('aside', { class: 'dk-side' }, h('header', {}, h('h2', {}, plural(changes.length, 'change')), pick), list);
    const step = (d) => { const all = shown(), i = all.findIndex((c) => c.n === at); if (all.length) go(all[(i + d + all.length) % all.length].n); };
    const head = () => sheet.head(view === 'pair' ? 'Yours left, theirs right' : 'Both in one text', 'Click a change to decide.', [
      wide() && ui.seg('How it is shown', [['pair', 'Side by side'], ['one', 'One text']], view, (v) => { view = v; from = -1; rows(change(at || 1).row, true); head(); }),
      arrow('Previous change', 'M14.5 6l-6 6 6 6', () => step(-1)), arrow('Next change', 'M9.5 6l6 6-6 6', () => step(1))].filter(Boolean));
    const arrow = (label, d, fn) => h('button', { class: 'icon-btn', 'aria-label': label, title: label, onclick: fn }, icon(d));

    let from = -1;
    /** The rows round one place. A long comparison has thousands of them, so only a part is there at a time. */
    function rows(index, again) {
      const start = Math.floor(index / BATCH) * BATCH, end = Math.min(report.rows.length, start + BATCH);
      if (start === from && !again) return;
      from = start;
      sheet.wide(view === 'pair');
      sheet.put(start > 0 && button('Show what comes before', () => { rows(start - 1); sheet.room.scrollTop = sheet.room.scrollHeight; }, 'quiet'),
        report.rows.slice(start, end).map(view === 'pair' ? pair : one),
        end < report.rows.length && button('Go on reading', () => { rows(end); sheet.room.scrollTop = 0; }, 'quiet'));
      roam(sheet.room);
    }
    /** One change in the text. What is struck through goes; what is kept as yours is amber. */
    function bit(part, end) {
      const kept = omit.has(part.n), c = change(part.n), value = part[end], text = value.trim() || (part.kind === 'layout' ? '¶' : '');
      if (!text) return '';
      const kind = end === 'a' ? (kept ? 'stays' : 'old') : kept ? 'goes' : 'new';
      const m = mark(ui, kind, text, `Change ${part.n}, ${c.label}: ${short(text, 80)}${kept ? ', kept as yours' : ''}`, (it) => ask1(part.n, it));
      m.dataset.n = part.n;
      return [value.match(/^\s*/)[0], m, value.trim() ? value.match(/\s*$/)[0] : ''];
    }
    const words = (row, ends) => row.parts.flatMap((p) => (p.n ? ends.flatMap((x, i) => { const got = bit(p, x); return i && got && p.a.trim() && !/^\s/.test(p[x]) ? [' ', ...[got].flat()] : got; }) : p[ends.at(-1)] || p.a));
    const hints = (row, end) => [row.move && (omit.has(row.move.n) ? 'Stays where you had it' : end === 'a' ? 'Was here before' : 'Moved here'), row[end]?.doubt && 'Hard to read in the scan'].filter(Boolean).join(' · ');
    function pair(row) {
      const cell = (end) => {
        const it = row[end], small = it && hints(row, end), box = h('div', { class: 'dk-cell', 'aria-label': (end === 'a' ? 'Yours' : 'Theirs') + (it ? ', ' + it.where : ', nothing here') },
          it && h(it.head ? 'strong' : 'div', { dir: 'auto' }, ...words(row, [end])), small && moved(row, small));
        return box;
      };
      return h('div', { class: 'dk-pair', 'data-row': report.rows.indexOf(row) }, cell('a'), cell('b'));
    }
    function one(row) {
      const it = row.b || row.a, small = hints(row, row.b ? 'b' : 'a');
      return h('div', { class: 'dk-bit' + (it.head ? ' dk-head' : ''), 'data-row': report.rows.indexOf(row), dir: 'auto' }, h('div', {}, ...words(row, ['a', 'b'])), small && moved(row, small));
    }
    const moved = (row, text) => (row.move ? Object.assign(h('small', {}, mark(ui, 'seen', text, `Change ${row.move.n}, moved`, (it) => ask1(row.move.n, it)))) : h('small', {}, text));

    /** A change with the few words round it, so that one sees in the list already what "not" is about. */
    function gistOf(c) {
      if (c.kind === 'layout') return ['Only the look: spaces, a heading or a page break'];
      if (c.kind === 'moved') return [short(c.b || c.a || 'A passage', 90)];
      const parts = report.rows[c.row].parts, i = parts.findIndex((p) => p.n === c.n), near = (at, end) => { const s = parts[at]?.[end] || parts[at]?.b || ''; return s; };
      const value = h('b', {}, c.a && c.b ? `${short(c.a, 60)} → ${short(c.b, 60)}` : short(c.a || c.b, 110));
      if (c.column || i < 0 || parts.length < 2) return [value];
      // Not further than the sentence it stands in.
      const front = near(i - 1, 'b').split(/(?<=[.!?])\s+/).at(-1).trim().split(/\s+/), back = near(i + 1, 'b').split(/(?<=[.!?])\s/)[0].trim().split(/\s+/);
      const before = front.slice(-5).join(' '), after = back.slice(0, 5).join(' ');
      return [before && `${front.length > 5 ? '… ' : ''}${before} `, value, after && `${/^[.,;:!?)]/.test(after) ? '' : ' '}${after}${back.length > 5 ? ' …' : ''}`];
    }
    function item(c) {
      return h('div', { role: 'listitem' }, h('button', { class: 'dk-item', 'data-n': c.n, 'aria-current': c.n === at && 'true', onclick: () => go(c.n) },
        h('small', {}, c.label, c.column && ` · ${c.column}`), omit.has(c.n) && h('i', { class: 'dk-tag yours' }, 'Kept mine'), h('span', {}, ...gistOf(c)), told.has(c.n) && h('span', { class: 'dk-told' }, told.get(c.n))));
    }
    function draw() {
      const all = shown(), start = Math.max(0, Math.floor(all.findIndex((c) => c.n === at) / 100) * 100);
      list.replaceChildren(...(all.length ? all.slice(start, start + 100).map(item) : [h('p', { class: 'note' }, mode === 'yours' ? 'You take all of theirs so far. Click a change in the text to keep yours.' : 'Nothing of this kind.')]),
        ...(start ? [button('Earlier in the list', () => go(all[start - 1].n), 'quiet dk-more')] : []), ...(start + 100 < all.length ? [button('Further down the list', () => go(all[start + 100].n), 'quiet dk-more')] : []));
      sum.textContent = omit.size ? `You keep ${plural(omit.size, 'change')} as yours and take the other ${changes.length - omit.size}.` : 'Taken as they are, unless you click a change and keep yours.';
      all1.hidden = !omit.size;
    }
    const light = () => {
      for (const m of sheet.room.querySelectorAll('.dk-at')) m.classList.remove('dk-at');
      for (const m of sheet.room.querySelectorAll(`[data-n="${at}"]`)) m.classList.add('dk-at');
      for (const b of list.querySelectorAll('.dk-item')) b.dataset.n === String(at) ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
    };
    /** Shows one change, in the text and in the list. */
    function go(n, first) {
      at = n;
      shut();
      rows(change(n).row);
      if (!list.querySelector(`[data-n="${n}"]`)) { if (!shown().some((c) => c.n === n)) (mode = 'all'), (pick.value = 'all'); draw(); }
      light();
      if (!first) sheet.see(sheet.room.querySelector('.dk-at') || sheet.room.querySelector(`[data-row="${change(n).row}"]`));
      list.querySelector(`[data-n="${n}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    /** The card at a change: what it is, and the two ways. */
    function ask1(n, it) {
      const c = change(n);
      at = n;
      light();
      list.querySelector(`[data-n="${n}"]`)?.scrollIntoView({ block: 'nearest' });
      const settle = (keep) => { keep ? omit.add(n) : omit.delete(n); const top = sheet.room.scrollTop; rows(c.row, true); sheet.room.scrollTop = top; draw(); light(); };
      const way = (text, keep) => h('button', { class: 'btn', 'aria-pressed': String(omit.has(n) === keep), autofocus: omit.has(n) === keep, onclick: () => { close(); settle(keep); const next = sheet.room.querySelector(`[data-n="${n}"]`); next?.focus({ preventScroll: true }); } }, text);
      const close = bubble(ui, it, `Change ${n} of ${changes.length}`, h('header', {}, h('b', {}, `${c.label} · ${n} of ${changes.length}`),
        arrow('Previous change', 'M14.5 6l-6 6 6 6', () => hop(-1)), arrow('Next change', 'M9.5 6l6 6-6 6', () => hop(1))),
      c.kind === 'layout' ? h('p', {}, 'Only the look has changed: spaces, a heading or a page break.') : c.kind === 'moved' ? h('p', {}, 'This passage stands in another place now.') :
        h('p', {}, c.a && h('del', {}, short(c.a, 160)), c.a && c.b && ' → ', c.b && h('ins', {}, short(c.b, 160))),
      h('p', { class: 'dk-small' }, [c.column, c.where].filter(Boolean).join(' · '), c.doubt && ' · Hard to read in the scan, so look at the original.'), told.has(n) && h('p', { class: 'dk-small' }, told.get(n)),
      h('div', { class: 'dk-choice' }, way('Keep mine', true), way('Take theirs', false)));
    }
    function hop(d) {
      step(d);
      const it = sheet.room.querySelector(`[data-n="${at}"]`);
      if (it) ask1(at, it);
    }
    const all1 = button('Take all of theirs', () => { omit.clear(); rows(change(at || 1).row, true); draw(); light(); }, 'quiet');
    page.show({ at: 2, text, act: ui.acts({ quiet: files, main: button('Save my copy', save, 'flow') }) }, over,
      keys && ui.card(ui.field('Rows belong together by', ui.select('Rows belong together by', keys, key, (v) => compare(v)), 'The column that names each row, such as an article number.')),
      h('div', { class: 'dk-stage' }, sheet, side),
      h('div', { class: 'dk-foot' }, sum, ui.acts({ away: button('Swap the two', swap, 'quiet'), quiet: all1, other: [button('Explain them to me', explain), button('Write to them', write)] })),
      ...warnings.map((w) => note(w, 'tip')));
    head();
    draw();
    rows(changes[0].row);
    go(1, true);
    review.go = go;
    review.draw = () => (draw(), rows(change(at || 1).row, true), light());
  }
  async function swap() {
    const got = await work('Swapping the two…', () => ask('swap'));
    if (got) state = got, compare();
  }

  // --- what to do with it ---------------------------------------------------------------------------------------------
  function save() {
    shut();
    let way = report.tracked && omit.size < report.changes.length ? 'tracked' : 'marked';
    const choice = (value, title, text, off) => h('label', { class: 'dk-way' }, h('input', { type: 'radio', name: 'way', value, checked: way === value, disabled: off, onchange: () => (way = value) }), h('b', {}, title), h('span', {}, text));
    ui.dialog({ title: 'Which kind of copy?', text: 'Both of your files stay as they are.', body: h('div', { class: 'dk-ways' },
      choice('tracked', 'Word, with tracked changes', report.tracked ? 'Looks like your version. Whoever opens it can take or refuse each change.' : /\.(docx|txt)$/i.test(name(state.files[0])) ? 'Not possible here: something changed in a table or another part that has to stay as it is.' : 'Not possible here: that needs a Word or text file as the earlier version.', !report.tracked || omit.size === report.changes.length),
      choice('marked', 'A copy to read, with the changes marked', 'It does not look like the original. A list at the end says what you kept.')),
    acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: button('Choose where to save', () => { close(); write1(way); }, 'main') }) });
  }
  async function write1(way) {
    const got = await work('Writing the copy…', () => ask('save', { ...decided(), tracked: way === 'tracked' }));
    if (got) page.say(got.reused ? `The same copy was there already: ${got.name}.` : `Saved as ${got.name}. Both of your files are as they were.`, 'good');
  }
  async function write() {
    shut();
    const text = await work('Writing a draft…', () => ask('draft', decided()));
    if (!text) return;
    const box = ui.area({ value: text, 'aria-label': 'Your mail', rows: 13, spellcheck: false });
    ui.dialog({ title: 'A mail to them', wide: true, text: omit.size ? 'About what you want to keep. Change it as you like: nothing is sent from here.' : 'It asks about the changes that matter most. Change it as you like: nothing is sent from here.', body: box, first: box,
      acts: (close) => ui.acts({ other: button('Close', () => close()), main: button('Copy it', async () => {
        try { await navigator.clipboard.writeText(box.value); ui.toast('Copied. Paste it into your mail.'); close(); } catch { box.select(); ui.toast('Press Ctrl+C to copy it.'); }
      }, 'main') }) });
  }
  async function explain() {
    shut();
    if (!state.cloud) return page.say('Explaining needs your OpenAI key. You can add it in Settings. Everything else on this page works without it.', 'bad');
    const packet = await work('Getting the passages ready…', () => ask('preview', { id: report.id }));
    if (!packet) return;
    ui.dialog({ title: 'Explain these changes?', wide: true, text: `Only these ${packet.shown.length > 1 ? packet.shown.length + ' passages go' : 'words go'} to OpenAI, without the names of your files. It costs ${price(packet.budget)} at the most.`,
      body: h('div', { class: 'dk-scroll' }, ...packet.shown.map((c) => h('div', { class: 'dk-item' }, h('b', {}, c.label), h('span', {}, [c.a, c.b].filter(Boolean).join(' → '))))),
      acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: button('Send and explain', async () => {
        close();
        const got = await work('Asking what they mean for you…', () => ask('explain', { token: packet.token, id: report.id }));
        if (!got) return;
        told = new Map(got.map((x) => [x.n, x.text]));
        review.draw();
        page.say('Each explanation stands with its change. Check it against the text before you rely on it.', 'good');
      }, 'main') }) });
  }

  on((event) => {
    if (gone) return;
    if (event.expired) {
      shut();
      report = null;
      return page.show({ text: '' }, ui.empty('Your account was changed', 'Open this page again to go on.', { mark: icon(...ICONS.changes) }));
    }
    if (event.progress) page.tell(event.progress);
    const action = event.intent?.action;
    if (!action || page.busy || document.querySelector('dialog[open]')) return;
    if (!report && ['folders', 'threads'].includes(action)) return lookup(action);
    if (!report || event.id !== report.id) return;
    if (action === 'draft') write();
    if (action === 'save' && change(event.intent.n)) {
      omit = new Set([event.intent.n]);
      review.draw();
      review.go(event.intent.n);
      save();
    }
  });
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
    else if (open === 'sample') sample();
  } catch (e) { leave(); throw e; }
  return leave;
}
