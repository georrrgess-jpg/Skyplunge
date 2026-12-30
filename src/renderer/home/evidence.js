// "Table from files": dates, names and totals out of many files in one table. Every value can be pressed, and then the
// sentence it comes from is shown. The page knows the names of files and short quotes, never where the files are.
import { ICONS } from '../icons.js';
import { desk, door, plural, shut } from './desk.js';

const PRESETS = {
  Invoices: ['Vendor', 'Invoice number', 'Due date', 'Total'],
  Contracts: ['Start date', 'End date', 'Notice period', 'Fee'],
  'Job offers': ['Role', 'Location', 'Salary', 'Start date'],
  'My own': [''],
};
const ACCEPT = ['.pdf', '.docx', '.docm', '.xlsx', '.xlsm', '.pptx', '.pptm', '.csv', '.tsv', '.rtf', '.md', '.markdown', '.txt'];
const gaps = (r) => r.state === 'ready' && r.cells.some((c) => !c);
const doubtful = (r) => r.state !== 'pending' && (r.warning || gaps(r) || r.cells.some((c) => (c?.conflict || c?.unsure) && !c.checked));
const sample = () => ({
  name: 'Studio supplies', total: 3, done: 3, failed: 0, sample: true, fields: ['Vendor', 'Due date', 'Total'],
  rows: [['Paper.pdf', 'Paper Mill', 'Mar 18', '$175.00'], ['Ink.docx', 'Studio Ink', 'Mar 21', '$248.50'], ['Binders.txt', 'Book Bindery', null, '$96.00']].map(([name, vendor, due, total], i) => ({
    name, id: String(i), state: 'ready', cells: [vendor, due, total].map((value, k) => value && {
      value, origin: 'local', where: ['Page 1', 'Paragraph 2', 'Line 4'][i], quote: [`Supplier: ${vendor}`, `Please pay by ${due}.`, `Invoice total including tax: ${total}`][k] }),
  })),
});

export async function mount(el, { call, on, ui, open, detail, go, ask: other }) {
  const { h, icon, button, note } = ui, sign = (name) => icon(...ICONS[name]);
  let state = await call('enter');
  const { session, limits } = state, given = state.given, ask = (name, data) => call(name, { session, ...data });
  let gone = false, screen = 'home', late = null, update = null, box = null;
  const page = desk(el, ui, { title: 'Table from files', text: 'Get dates, names and totals out of many files into one table.', steps: ['Choose the files', 'Choose the columns', 'Check and save'], stop: () => ask('cancel').catch(() => {}) });
  const work = async (label, fn) => { const got = await page.work(label, fn); return gone ? undefined : got; };
  const show = (name, ...what) => { screen = name; update = null; shut(); page.show(...what); };

  // --- the start -----------------------------------------------------------------------------------------------------
  const area = (more) => door(ui, 'evidence', { ask: other, many: true, accept: ACCEPT, done: async () => compose(null, await ask('given')), title: 'Drop the files here', text: 'Up to 60: PDF, Word, Excel, PowerPoint, CSV or text. Scans without text are left out.', choose: 'Choose files', ...more });
  function home() {
    detail?.(null);
    const room = state.tables.length < limits.tables && !state.running;
    const drop = room && area({ over: el }), said = (t) => (t.id === state.running ? `reading, ${t.done} of ${t.total}` : t.done < t.total ? `not finished, ${t.done} of ${t.total} read` : t.failed ? `${plural(t.failed, 'file')} I couldn’t read` : 'ready');
    if (drop) drop.classList.add('dk-wide'), drop.dataset.guide = 'open'; // the place a guide points at
    const art = h('div', { class: 'ev-mini', 'aria-hidden': 'true' }, ...['Paper', '$175', 'Ink', '$249', 'Binders', '$96'].map((x) => h('span', {}, x)));
    show('home', { at: room ? 1 : 0 }, drop || note(state.running ? 'I am still reading for another table. Open it to see how far I am, or to stop.' : 'Delete a table you no longer need to make room for a new one.', 'wait'),
      room && note('I read the files on this PC. That costs nothing, and the files stay as they are.', 'safe'),
      state.tables.length > 0 && ui.section('Your tables', {}, h('div', { class: 'card' }, ...state.tables.map((t) => ui.row({ mark: sign('evidence'), title: t.name, sub: `${plural(t.total, 'file')}, ${said(t)} · ${ui.ago(t.at)}`, acts: [button('Open', () => load(t.id))] })))),
      ui.example({ art, title: 'Three invoices in one table', text: 'Press a value to see the sentence it comes from.', open: () => board(sample()) }));
    if (state.error) page.say(state.error, 'bad');
  }
  async function load(id) {
    const view = await work('Opening the table…', () => ask('view', { id }));
    if (!view) return;
    state = view;
    state.table ? board(state.table) : home();
  }

  // --- a new one -----------------------------------------------------------------------------------------------------
  /** @param to the table that gets more files, or null for a new one  @param got the files that are there already */
  function compose(to, got = [], from = {}) {
    let preset = !from.preset ? 'Invoices' : PRESETS[from.preset.name] ? from.preset.name : 'My own', names = (from.preset?.fields || PRESETS[preset]).slice(), files = got;
    const name = ui.input({ value: to?.name || from.preset?.name || preset, maxlength: limits.label, autocomplete: 'off', oninput: () => { typed = true; ready(); } });
    let typed = false;
    const list = h('ul', { class: 'dk-files' }), columns = h('div', { class: 'ev-columns' }), count = h('p', { class: 'note', role: 'status' });
    const start = button(to ? 'Add them' : 'Make the table', make, 'flow'), more = area({ small: true, over: el, sign: ICONS.plus, title: 'More files', text: 'Drop them anywhere here.', done: async () => { files = await ask('given'); draw(); } });
    async function make() {
      const view = await work('Starting…', () => ask('start', { id: to?.id, ids: files.map((f) => f.id), name: name.value, fields: names.map((s) => s.trim()).filter(Boolean) }));
      if (view) state = view, board(view.table);
    }
    function ready() {
      const all = files.length + (to?.total || 0);
      start.disabled = !files.length || all > limits.files || (!to && (!name.value.trim() || !names.some((s) => s.trim())));
      count.textContent = all > limits.files ? `That is ${all - limits.files} too many. ${limits.files} fit into one table.` : `${plural(files.length, 'file')}${to ? `, and ${to.total} in the table already` : ''}.`;
    }
    function draw() {
      list.replaceChildren(...files.map((f) => h('li', {}, ui.kind(f.name, sign('page')), h('span', { title: f.name }, f.name), h('button', { class: 'ev-out', 'aria-label': `Leave out ${f.name}`, title: 'Leave it out', onclick: () => { files = files.filter((x) => x !== f); draw(); } }, icon('M7 7l10 10M17 7L7 17')))));
      ready();
    }
    function fields(focus = -1) {
      columns.replaceChildren(...names.map((text, i) => {
        const input = ui.input({ value: text, maxlength: limits.label, autocomplete: 'off', 'aria-label': `Column ${i + 1}`, placeholder: 'As it is called in the files', oninput: () => { names[i] = input.value; ready(); }, onkeydown: (e) => e.key === 'Enter' && !e.isComposing && i === names.length - 1 && names.length < limits.fields && (e.preventDefault(), add()) });
        return h('div', {}, input, names.length > 1 && h('button', { class: 'ev-out', 'aria-label': `Leave out column ${i + 1}`, title: 'Leave it out', onclick: () => { names.splice(i, 1); fields(Math.min(i, names.length - 1)); } }, icon('M7 7l10 10M17 7L7 17')));
      }), names.length < limits.fields && button('Another column', add, 'quiet'));
      if (focus >= 0) columns.querySelectorAll('input')[focus]?.focus();
      ready();
    }
    const add = () => { names.push(''); fields(names.length - 1); };
    const choose = ui.seg('What kind of files', Object.keys(PRESETS).map((k) => [k, k]), preset, (k) => { preset = k; names = PRESETS[k].slice(); if (!typed) name.value = k === 'My own' ? 'My table' : k; fields(k === 'My own' ? 0 : -1); });
    show('compose', { at: to ? 1 : 2, text: to ? `More files for “${to.name}”.` : 'What should be in the columns? Use the words your files use.', act: ui.acts({ quiet: button('Cancel', () => (to ? load(to.id) : home()), 'quiet'), main: start }) },
      !to && ui.section('The columns', {}, h('div', { class: 'card k-free' }, choose, columns, ui.field('What is the table called?', name))),
      ui.section('The files', {}, h('div', { class: 'card k-free' }, files.length ? list : null, count, more)), note('I keep the table and short quotes on this PC. Your files stay as they are, and nothing is sent.', 'safe'));
    detail?.({ title: to ? 'More files' : 'New table', key: 'compose', close: home });
    fields();
    draw();
    if (from.preset) make(); // Documents has asked already what they want
  }

  // --- the table -----------------------------------------------------------------------------------------------------
  function board(first) {
    let t = first, chosen = t.rows[0]?.id, index = 0, sort = null, up = true, only = false;
    const act = h('div', {}), going = h('div', {}), foot = h('div', { class: 'dk-foot' }), said = h('span', { class: 'dk-price', role: 'status' });
    const search = ui.input({ type: 'search', 'aria-label': 'Find in the table', placeholder: 'Find in the table', oninput: () => paint() });
    const filter = h('button', { class: 'btn', 'aria-pressed': 'false', onclick: () => { only = !only; paint(); } }, 'Only what needs a look');
    const grid = h('div', { class: 'ev-grid', tabindex: '-1' }), proof = h('div', { class: 'dk-scroll', 'aria-live': 'polite' });
    show(t.id || 'sample', { at: 3, title: t.name, text: t.sample ? 'An example. Press a value to see the sentence it comes from.' : 'Press a value to see the sentence it comes from.', act }, going,
      h('div', { class: 'ev-bar' }, search, filter, said), h('div', { class: 'dk-stage ev-stage', 'data-guide': 'review' }, h('section', { class: 'ev-board', 'aria-label': 'The table' }, grid), h('aside', { class: 'dk-side' }, h('header', {}, h('h2', {}, 'Where it says that')), proof)), foot);
    detail?.({ title: t.sample ? 'Example' : t.name, key: t.id || 'sample', close: home, open: () => (t.sample ? board(sample()) : load(t.id)) });
    const take = update = (next) => {
      if (gone || !next) return;
      state = next;
      if (!next.table) return home();
      t = next.table;
      draw();
    };
    const change = async (mode) => take(await ask(mode === 'pause' ? 'pause' : 'start', { id: t.id, mode }));
    const safely = (fn) => async () => { try { await fn(); } catch (e) { gone || page.say(e.message, 'bad'); } };
    function draw() {
      const reading = !t.sample && state.running === t.id, paused = !reading && t.done < t.total;
      act.replaceChildren(ui.acts({ quiet: button('All tables', () => load(), 'quiet'), main: t.sample ? button('Make my own', home, 'flow') : button('Save for Excel', () => save(t), reading || paused ? '' : 'flow') }));
      going.hidden = !reading && !paused;
      going.replaceChildren(...(reading || paused ? [h('div', { class: 'card k-free' }, ui.meter('Files read', t.done / t.total), h('p', { class: 'note', role: 'status' }, reading ? `Reading file ${Math.min(t.total, t.done + 1)} of ${t.total}. You can look at the first rows already.` : `${t.done} of ${t.total} files read. The rest waits for you.`),
        ui.acts({ main: reading ? button('Stop', safely(() => change('pause'))) : !state.running && button('Go on', safely(() => change('resume')), 'main') }))] : []));
      foot.replaceChildren(...(t.sample || reading ? [] : [ui.acts({ away: button('Delete the table', () => remove(t), 'quiet'), quiet: !state.running && button('Read changed files again', safely(() => change('refresh')), 'quiet'),
        other: !state.running && [t.failed > 0 && button('Try the failed ones again', safely(() => change('retry'))), t.total < limits.files && button('Add files', () => compose(t))].filter(Boolean) })]));
      if (state.error) page.say(state.error, 'bad');
      paint();
    }
    function inspect(r) {
      if (!r) return proof.replaceChildren();
      const c = r.cells[index], field = t.fields[index], out = [], keys = [];
      if (c) {
        const at = c.quote.indexOf(c.value);
        out.push(h('p', { class: 'ev-from' }, h('b', {}, field), `${r.name}, ${c.where.toLowerCase()}`), h('blockquote', { class: 'ev-quote', dir: 'auto' }, at < 0 ? c.quote : [c.quote.slice(0, at), h('mark', {}, c.value), c.quote.slice(at + c.value.length)]));
        if (c.conflict) out.push(note('The file has more than one value that fits. Look at it before you use this one.', 'wait'));
        if (c.unsure) out.push(note(`This sentence does not clearly say that it is about “${field}”. Look at it before you use it.`, 'wait'));
        if (c.origin === 'ai') out.push(note('OpenAI found this one. The sentence is really in the file.', 'tip'));
        keys.push(button(c.checked ? 'Not checked yet' : 'This is right', safely(async () => {
          if (t.sample) c.checked = !c.checked, paint();
          else take(await ask('check', { id: t.id, row: r.id, index, checked: !c.checked }));
          proof.querySelector('button')?.focus({ preventScroll: true });
        })), button('Copy the sentence', async () => { try { await navigator.clipboard.writeText(`${c.quote}\n${r.name}, ${c.where}`); ui.toast('Copied, with the place it comes from.'); } catch { page.say('That could not be copied.', 'bad'); } }, 'quiet'));
      } else {
        out.push(h('p', { class: 'ev-from' }, h('b', {}, field), r.name), note(r.state === 'failed' ? 'I couldn’t read this file.' : r.state === 'pending' ? 'I haven’t read this file yet.' : `I found nothing for “${field}”. The file may use another word for it.`, r.state === 'pending' ? '' : 'wait'));
      }
      if (r.warning) out.push(note(r.warning, 'wait'));
      if (!t.sample && r.state === 'ready') {
        if (gaps(r) && !state.running) keys.push(state.canAsk ? button('Look closer for what is missing', () => closer(t, r, take)) : button('Look closer with an OpenAI key', () => go('settings'), 'quiet'));
        keys.push(button('Show the file', safely(() => ask('show', { id: t.id, row: r.id })), 'quiet'));
      }
      proof.replaceChildren(...out, h('div', { class: 'ev-keys' }, ...keys));
    }
    function paint() {
      const find = search.value.trim().toLowerCase(), rows = t.rows.filter((r) => (!only || doubtful(r)) && (!find || [r.name, ...r.cells.map((c) => c?.value || '')].some((s) => s.toLowerCase().includes(find)))), value = (r) => (sort === -1 ? r.name : r.cells[sort]?.value);
      if (sort !== null) rows.sort((a, b) => (!value(a) || !value(b) ? Number(!value(a)) - Number(!value(b)) : value(a).localeCompare(value(b), undefined, { numeric: true, sensitivity: 'base' }) * (up ? 1 : -1)));
      const look = t.rows.filter(doubtful).length;
      filter.setAttribute('aria-pressed', String(only));
      filter.hidden = !look && !only;
      filter.textContent = look ? `Only what needs a look (${look})` : 'Only what needs a look';
      said.textContent = rows.length === t.rows.length ? plural(rows.length, 'file') : `${rows.length} of ${plural(t.rows.length, 'file')}`;
      const here = rows.find((r) => r.id === chosen) || rows[0];
      if (here) chosen = here.id;
      const held = grid.contains(document.activeElement) && document.activeElement.dataset.place, { scrollTop, scrollLeft } = grid;
      const heading = (text, i) => h('th', { scope: 'col', 'aria-sort': sort === i && (up ? 'ascending' : 'descending') }, h('button', { 'data-place': `sort${i}`, onclick: () => { up = sort !== i || !up; sort = i; paint(); } }, text, sort === i && (up ? ' ↑' : ' ↓')));
      const cell = (r, y, c, x) => {
        const on1 = chosen === r.id && x === index, badge = c?.checked ? 'checked' : c?.conflict ? 'more than one' : c?.unsure ? 'have a look' : '', text = c?.value || { pending: 'Waiting', failed: 'Can’t read' }[r.state] || 'Not found', key = `${y}-${x}`;
        const b = h('button', { class: 'ev-cell', 'data-place': key, tabindex: on1 ? '0' : '-1', 'data-short': text.length <= 28, 'data-is': !c ? (r.state === 'pending' ? 'wait' : 'gap') : c.checked ? 'good' : c.conflict || c.unsure ? 'more' : null, 'aria-pressed': String(on1), 'aria-label': [t.fields[x], r.name, text, badge].filter(Boolean).join(', '),
          onclick: () => {
            const was = grid.querySelector('.ev-cell[aria-pressed=true]');
            chosen = r.id;
            index = x;
            if (was) was.tabIndex = -1, was.setAttribute('aria-pressed', 'false');
            b.tabIndex = 0;
            b.setAttribute('aria-pressed', 'true');
            inspect(r);
          },
          onkeydown: (e) => {
            const to = { ArrowUp: [y - 1, x], ArrowDown: [y + 1, x], ArrowLeft: [y, x - 1], ArrowRight: [y, x + 1], Home: [y, 0], End: [y, r.cells.length - 1] }[e.key], next = to && grid.querySelector(`[data-place="${to.join('-')}"]`);
            if (to) e.preventDefault();
            if (next) next.focus(), next.click();
          } }, c?.checked && sign('check'), text, badge && !c.checked && h('small', {}, badge));
        return h('td', {}, b);
      };
      grid.replaceChildren(rows.length ? h('table', { 'aria-label': t.name }, h('thead', {}, h('tr', {}, heading('File', -1), ...t.fields.map(heading))), h('tbody', {}, ...rows.map((r, y) => h('tr', {}, h('th', { scope: 'row', title: r.name }, r.name), ...r.cells.map((c, x) => cell(r, y, c, x)))))) : h('p', { class: 'note' }, only ? 'Nothing needs a look any more.' : 'Nothing in the table fits that.'));
      grid.scrollTop = scrollTop;
      grid.scrollLeft = scrollLeft;
      if (held) grid.querySelector(`[data-place="${held}"]`)?.focus({ preventScroll: true });
      inspect(here);
    }
    draw();
  }
  function save(t) {
    const more = h('input', { type: 'checkbox', checked: true });
    box = ui.dialog({ title: 'Save for Excel', text: `All ${t.total} rows, also those that are hidden right now. What I didn’t find stays empty.`, body: h('label', { class: 'dk-tick' }, more, h('span', {}, 'With the sentences and the places they stand')),
      acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: button('Choose where to save', async () => {
        close();
        const got = await work('Writing the table…', () => ask('save', { id: t.id, sources: more.checked }));
        if (got) page.say(got.reused ? `The same table was there already: ${got.name}.` : `Saved as ${got.name}.`, 'good');
      }, 'main') }) });
  }
  function remove(t) {
    box = ui.dialog({ title: `Delete “${t.name}”?`, immediate: true, text: 'The table and its quotes are deleted from this PC. Your files and what you saved for Excel stay where they are.',
      acts: (close) => ui.acts({ other: button('Keep it', () => close()), main: button('Delete the table', async () => {
        close();
        const next = await work('Deleting…', () => ask('remove', { id: t.id }));
        if (next) state = next, home();
      }, 'danger') }) });
  }
  /** What is missing in one row: the passages that could answer it are shown first, and only go out with a yes. */
  async function closer(t, r, take) {
    const packet = await work('Looking for passages that could answer it…', () => ask('prepare', { id: t.id, row: r.id }));
    if (!packet) return;
    let sent = false;
    const count = r.cells.filter(Boolean).length;
    box = ui.dialog({ title: 'Send these passages?', wide: true, immediate: true, text: `To find ${packet.fields.join(', ')} in ${r.name}, only what you see here goes to OpenAI. It costs less than 1 cent. Look for anything personal first.${packet.held?.length ? ` I don’t ask about ${packet.held.join(', ')}, because that looks private.` : ''}`, body: h('div', { class: 'ev-excerpts' }, ...packet.excerpts.map((s) => h('blockquote', { dir: 'auto' }, s))),
      onclose: () => { box = null; if (!sent) ask('cancel').catch(() => {}); },
      acts: (close) => ui.acts({ other: button('Cancel', () => close()), main: button('Send them', async (e) => {
        if (e && e.isTrusted === false) return;
        sent = true;
        close();
        const next = await work('Asking about the passages…', () => ask('send', { token: packet.token }));
        if (!next) return;
        const found = next.table.rows.find((v) => v.id === r.id).cells.filter(Boolean).length - count;
        take(next);
        page.say(found > 0 ? `${plural(found, 'value')} more, each with its sentence.` : 'Nothing came back that is really in the file.', found > 0 ? 'good' : 'bad');
      }, 'main') }) });
  }

  on((event) => {
    if (gone) return;
    if (event.stopped) document.querySelector('dialog[open]')?.remove();
    if (!event.id || screen === 'compose' || screen === 'sample') return;
    if (late && !event.finished && !event.removed) return;
    clearTimeout(late);
    const mine = screen;
    late = setTimeout(async () => {
      late = null;
      if (gone || mine !== screen || page.busy) return;
      try {
        const view = await ask('view', { id: screen === 'home' ? undefined : screen });
        if (gone || mine !== screen) return;
        screen === 'home' ? ((state = view), home()) : update?.(view);
      } catch (e) { gone || page.say(e.message, 'bad'); }
    }, event.finished || event.removed ? 0 : 200);
  });
  function leave() {
    if (gone) return;
    gone = true;
    clearTimeout(late);
    shut();
    if (box) document.querySelector('dialog[open]')?.remove();
    el.replaceChildren();
    window.removeEventListener('pagehide', leave);
    call('leave', session).catch(() => {});
  }
  window.addEventListener('pagehide', leave);
  if (given) compose(null, given.files, { preset: given.preset });
  else if (open === 'sample') board(sample());
  else if (open) await load(open), screen === 'home' && !page.body.childElementCount && home();
  else if (state.table) board(state.table);
  else home();
  return leave;
}
