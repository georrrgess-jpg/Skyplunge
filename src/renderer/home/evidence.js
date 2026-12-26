// No paths or unreviewed document text cross the bridge to this page.
import { ICONS } from '../icons.js';

const templates = {
  Invoices: ['Vendor', 'Invoice number', 'Due date', 'Total'],
  Contracts: ['Start date', 'End date', 'Notice period', 'Fee'],
  'Job offers': ['Role', 'Location', 'Salary', 'Start date'],
  Custom: [''],
};
const plural = (n, word) => n === 1 ? '1 ' + word : n + ' ' + word + 's';
const hasGap = (r) => r.state === 'ready' && r.cells.some((c) => !c);
const flagged = (r) => r.state !== 'pending' && (r.warning || hasGap(r) || r.cells.some((c) => c?.conflict && !c.checked));
const sample = () => ({
  name: 'Studio supplies', total: 3, done: 3, failed: 0, sample: true,
  fields: ['Vendor', 'Due date', 'Total'],
  rows: [
    ['Paper.pdf', 'Paper Mill', 'Mar 18', '$175.00'],
    ['Ink.docx', 'Studio Ink', 'Mar 21', '$248.50'],
    ['Binders.txt', 'Book Bindery', null, '$96.00'],
  ].map(([name, vendor, due, total], i) => ({
    name, id: String(i), state: 'ready',
    cells: [vendor, due, total].map((value, k) => value && ({
      value, quote: ['Supplier · ' + vendor, 'Payment due by ' + due, 'Invoice total including tax · ' + total][k],
      where: ['Page 1', 'Paragraph 2', 'Line 4'][i], origin: 'local',
    })),
  })),
});

export async function mount(el, { call, on, ui, open, detail, go }) {
  const { h, icon, button, head, toast, labelled, dialog, acts } = ui;
  let state = await call('enter');
  const { session, limits } = state, ask = (name, data) => call(name, { session, ...data });
  let gone = false, closeBox, screen, refreshTimer, version = 0;
  const shell = h('div', { class: 'evidence-home' }), status = h('div', { class: 'ev-status', role: 'status' });
  const note = (text) => h('p', { class: 'ev-note' }, text);
  const line = (...children) => h('div', { class: 'ev-line' }, ...children);
  const label = (text, id) => h('span', { class: 'ev-label' }, icon(...ICONS[id]), text);
  const act = (name, run, kind = '') => button(name, async (e) => {
    const b = e.currentTarget;
    if (b.disabled || b.hasAttribute('aria-busy')) return;
    try { await ui.busy(b, () => run(e)); }
    catch (err) { if (!gone && !/abort|stopped/i.test(err.message)) toast(err.message); }
  }, kind);
  const show = (page, ...body) => {
    screen = page;
    version++;
    shell.replaceChildren(...body.filter(Boolean));
    status.textContent = state.error || '';
    if (shell.isConnected) shell.querySelector('h1')?.focus();
  };
  const endBox = () => { closeBox?.(); closeBox = null; };
  const stored = (t) => t.id === state.running ? 'Reading' : t.done < t.total ? 'Paused' : t.failed ? 'Check files' : 'Ready';
  function home() {
    detail?.(null);
    const first = state.tables.length < limits.tables && !state.running;
    const saved = state.tables.map((t) => h('button', { class: 'ev-saved', onclick: () => load(t.id) },
      icon(...ICONS.evidence), h('span', {}, h('b', {}, t.name), h('small', {}, plural(t.total, 'file') + ' · ' + new Date(t.at).toLocaleDateString())),
      h('span', {}, stored(t), t.done < t.total && ' · ' + t.done + '/' + t.total), icon('M9 6l6 6-6 6')));
    const start = () => compose();
    const feature = h('section', { class: 'card ev-hero' },
      h('div', { class: 'ev-pitch' }, label('On this PC', 'shield'), h('h2', {}, 'Find the details that matter.'),
        note('Choose your files and columns. Compare dates, totals or terms, then select a value to read the exact quote.'),
        line(first && button('New table', start, 'main'), button('Explore an example', () => board(sample())))),
      h('div', { class: 'ev-mini', 'aria-hidden': 'true' },
        h('div', {}, ['Document', 'Due date', 'Total'].map((s) => h('span', {}, s))),
        ...sample().rows.map((r) => h('div', {}, [r.name, r.cells[1]?.value || 'Missing', r.cells[2].value].map((s) => h('span', {}, s)))),
        h('p', {}, icon(...ICONS.page), 'Invoice total including tax ', h('mark', {}, '$175.00'))));
    show('home', head('Evidence tables', 'Compare documents side by side and trace each result to its source.'),
      feature, saved.length > 0 && h('section', { class: 'group' }, h('h2', {}, 'Saved here'), h('div', { class: 'card ev-library' }, saved)),
      !first && note(state.running ? 'Open the running table to follow its progress or pause it.' : 'Remove an older table to make room for a new one.'),
      h('div', { class: 'ev-foot' }, label('Private by default', 'shield'),
        note('No model is needed for a local comparison. For missing values you can review excerpts and choose to send them to OpenAI.')));
  }
  async function load(id) {
    const current = ++version;
    try {
      const view = await ask('view', { id });
      if (current !== version || gone) return;
      state = view;
      if (state.table) board(state.table);
      else home();
    } catch (e) { if (!gone) toast(e.message); }
  }
  function compose(existing) {
    const adding = !!existing, title = h('input', { class: 'input', value: existing?.name || 'Invoices', maxlength: limits.label, autocomplete: 'off' });
    let preset = 'Invoices', names = templates.Invoices.slice(), choices = [];
    const presets = h('div', { class: 'ev-line ev-presets', role: 'group', 'aria-label': 'Column presets' });
    const fields = h('div', { class: 'ev-fields' }), list = h('div', { class: 'ev-list' });
    const count = h('strong', { role: 'status' }), files = h('div', { class: 'ev-files' });
    const picked = () => choices.filter((f) => f.include);
    const select = act('Choose documents', async () => {
      const got = await ask('choose', { keep: picked().map((c) => c.id) });
      if (got === null || gone) return;
      choices = got.map((choice) => ({ ...choice, include: choices.find((f) => f.id === choice.id)?.include ?? true }));
      display();
    }, 'flow');
    const start = act(adding ? 'Add to table' : 'Build table', async () => {
      const fields = names.map((s) => s.trim()).filter(Boolean);
      const view = await ask('start', { id: existing?.id, ids: picked().map((f) => f.id), name: title.value, fields });
      if (gone) return;
      state = view;
      board(view.table);
    }, 'main');
    function ready() {
      const n = picked().length, total = n + (existing?.total || 0);
      start.disabled = !n || total > limits.files || (!adding && (!title.value.trim() || !names.some((s) => s.trim())));
      count.textContent = !choices.length ? '' : n + ' of ' + choices.length + ' selected' + (total > limits.files ? ' · Maximum 60 per table' : '');
    }
    function display() {
      select.textContent = choices.length ? 'Choose more' : 'Choose documents';
      const all = (include) => { for (const f of choices) f.include = include; display(); };
      list.replaceChildren(...choices.map((f, i) => h('label', {},
        h('input', { type: 'checkbox', checked: f.include, onchange: (e) => { f.include = e.target.checked; ready(); } }),
        h('span', {}, f.name), h('small', {}, '#' + (i + 1)))));
      files.replaceChildren(line(select, count, choices.length ? button('Select all', () => all(true), 'quiet') : null,
        choices.length ? button('Clear selection', () => all(false), 'quiet') : null), list);
      ready();
    }
    function columns(focus = -1) {
      for (const b of presets.children) b.setAttribute('aria-pressed', String(b.textContent === preset));
      const edits = names.map((name, i) => {
        const box = h('input', { class: 'input', value: name, maxlength: limits.label, 'aria-label': 'Column ' + (i + 1), placeholder: 'Column name',
          oninput: () => { names[i] = box.value; ready(); },
          onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing && i === names.length - 1 && names.length < limits.fields) more(); } });
        const remove = h('button', { class: 'btn quiet', 'aria-label': 'Remove column ' + (i + 1), onclick: () => {
          names.splice(i, 1); columns(Math.min(i, names.length - 1));
        } }, '×');
        return h('div', {}, box, names.length > 1 && remove);
      });
      const more = () => { names.push(''); columns(names.length - 1); };
      fields.replaceChildren(...edits, ...(names.length < limits.fields ? [button('+ Add column', more, 'quiet')] : []));
      if (focus >= 0) fields.querySelectorAll('input')[focus]?.focus();
      ready();
    }
    title.addEventListener('input', ready);
    for (const [name, values] of Object.entries(templates)) {
      presets.append(button(name, () => {
        if (title.value === preset || !title.value.trim()) title.value = name === 'Custom' ? '' : name;
        preset = name; names = values.slice(); columns();
      }));
    }
    columns(); display();
    show('compose', head(adding ? 'Add documents' : 'New evidence table', adding ? existing.name : 'Use labels you expect to see in your documents.'),
      h('div', { class: 'card ev-compose' },
        adding ? line(...existing.fields.map((f) => h('b', {}, f))) : h('section', {}, presets, labelled('Table name', title), h('h2', {}, 'Columns'), fields),
        h('section', {}, h('h2', {}, 'Documents'), note('Choose up to 60 files with selectable text. PDF, Word, Excel, PowerPoint, CSV, RTF, Markdown and plain text are supported. Scanned images are skipped.'), files),
        note('I’ll keep the paths, results and short quotes on this PC. Your documents stay unchanged.'),
        acts({ away: button('Cancel', () => adding ? load(existing.id) : home(), 'quiet'), main: start })));
  }
  function exportTable(t) {
    const include = h('input', { type: 'checkbox', checked: true });
    closeBox = dialog({ title: 'Save a CSV copy', text: 'Export all ' + t.total + ' rows, including rows hidden by filters. Empty cells stay blank.',
      body: h('label', { class: 'ev-check' }, include, 'Include quotes, locations and review marks'),
      acts: (close) => acts({ other: button('Cancel', () => close()), main: act('Choose where to save', async () => {
        close();
        const result = await ask('save', { id: t.id, sources: include.checked });
        if (result) toast((result.reused ? 'Identical copy already saved as ' : 'Saved ') + result.name);
      }, 'main') }),
    });
  }
  function removeTable(t) {
    closeBox = dialog({ title: 'Remove “' + t.name + '”?', immediate: true, text: 'This clears the table, quotes and saved progress on this PC. Your documents and exported copies stay in place.',
      acts: (close) => acts({ other: button('Keep table', () => close()), main: act('Remove table', async () => {
        close();
        state = await ask('remove', { id: t.id });
        if (!gone) home();
      }, 'danger') }),
    });
  }
  function review(t, r, apply) {
    const info = h('div', { role: 'status' }, 'Reading the document on this PC…');
    const body = h('div', { class: 'ev-excerpts' }), actions = h('div', { class: 'acts' });
    let done = false, sending = false;
    const close = closeBox = dialog({ title: 'Review excerpts', wide: true, immediate: true, text: r.name, body: [info, body],
      acts: (close) => (actions.append(button('Cancel', () => close())), actions),
      onclose: () => {
        if (!done) ask('cancel').catch(() => {});
        done = true;
        body.replaceChildren();
        actions.replaceChildren();
      },
    });
    ask('prepare', { id: t.id, row: r.id }).then((packet) => {
      if (done || gone) return;
      info.textContent = 'Only these columns and excerpts will be sent to OpenAI. Check for personal information. This uses your API credit.';
      body.append(h('b', {}, packet.fields.join(' · ')), ...packet.excerpts.map((s) => h('blockquote', {}, s)));
      actions.append(act('Send excerpts', async (e) => {
        if (!e.isTrusted || sending || done) return;
        sending = true;
        info.textContent = 'Checking the excerpts. Cancel stops waiting but cannot recall a sent request.';
        try {
          const next = await ask('send', { token: packet.token });
          if (done || gone) return;
          const found = next.table.rows.find((v) => v.id === r.id).cells.filter(Boolean).length - r.cells.filter(Boolean).length;
          done = true;
          close();
          apply(next);
          toast(found ? 'Added ' + plural(found, 'quoted value') + '.' : 'No new result matched the text exactly.');
        } catch (err) {
          if (!done) { info.textContent = err.message; e.target.disabled = true; }
        }
      }, 'main'));
    }).catch((err) => { if (!done) info.textContent = err.message; });
  }
  let updateTable;
  function board(initial) {
    let t = initial, chosen = t.rows[0]?.id, index = 0, sort = null, ascending = true, only = false;
    const current = () => !gone && screen === t.id;
    const tools = h('div', { class: 'ev-line' }), progress = h('div', { class: 'ev-progress' });
    const search = h('input', { type: 'search', class: 'input', 'aria-label': 'Search table', placeholder: 'Search documents or values', oninput: () => paint() });
    const filter = button('Needs attention', () => { only = !only; paint(); });
    const count = h('span', { class: 'ev-note', role: 'status' });
    const grid = h('div', { class: 'ev-grid' }), proof = h('div', { class: 'ev-proof', 'aria-live': 'polite' });
    const apply = updateTable = (next) => {
      if (!current()) return;
      state = next;
      if (!next.table) return home();
      t = next.table;
      draw();
    };
    const change = async (mode) => apply(await ask(mode === 'pause' ? 'pause' : 'start', { id: t.id, mode }));
    function draw() {
      const working = !t.sample && state.running === t.id, paused = !working && t.done < t.total;
      const n = t.rows.filter(hasGap).length;
      const statusText = t.sample ? 'Sample data' : working ? 'Reading locally' : paused ? 'Paused' : 'Saved on this PC';
      progress.replaceChildren(line(label(statusText, t.sample ? 'evidence' : 'shield'),
        h('b', {}, t.done + ' of ' + plural(t.total, 'file') + ' processed'),
        note([n && plural(n, 'row') + (n === 1 ? ' with a gap' : ' with gaps'), t.failed && t.failed + ' unreadable'].filter(Boolean).join(' · '))),
        ui.meter('Documents processed', t.done / t.total));
      status.textContent = state.error || '';
      if (t.sample) tools.replaceChildren(button('Create my own', () => { detail?.(null); compose(); }, 'main'));
      else {
        const actions = [];
        if (working) actions.push(act('Pause', () => change('pause'), 'main'));
        else {
          if (!state.running) {
            if (paused) actions.push(act('Resume', () => change('resume'), 'main'));
            if (t.failed) actions.push(act('Retry failed', () => change('retry')));
            actions.push(act('Refresh changed', () => change('refresh')));
            if (t.total < limits.files) actions.push(button('Add documents', () => compose(t)));
          }
          actions.push(button('Export CSV', () => exportTable(t), 'flow'), button('Remove', () => removeTable(t), 'quiet'));
        }
        tools.replaceChildren(...actions);
      }
      paint();
    }
    function inspect(r) {
      if (!r) { proof.replaceChildren(); return; }
      const c = r.cells[index], field = t.fields[index], children = [];
      if (c) {
        const at = c.quote.indexOf(c.value);
        children.push(line(label(c.origin === 'ai' ? 'AI match' : 'Local match', 'page'), h('b', {}, field), note(r.name + ' · ' + c.where)),
          h('blockquote', { dir: 'auto' }, c.quote.slice(0, at), h('mark', {}, c.value), c.quote.slice(at + c.value.length)));
        if (c.conflict) children.push(note('More than one value matched. Check which one applies before using this result.'));
      } else {
        const why = r.state === 'failed' ? 'Couldn’t read this file' : r.state === 'pending' ? 'Waiting to read' : 'No match for “' + field + '”';
        children.push(line(label(why, 'warn'), note(r.name)));
        if (r.state === 'ready') children.push(note('The local reader couldn’t confirm a value. The text may use a different label.'));
      }
      if (r.warning) children.push(note(r.warning));
      const actions = [];
      if (c) {
        actions.push(act(c.checked ? 'Undo check' : 'Mark checked', async () => {
          if (t.sample) { c.checked = !c.checked; paint(); }
          else apply(await ask('check', { id: t.id, row: r.id, index, checked: !c.checked }));
          proof.querySelector('button')?.focus({ preventScroll: true });
        }));
        actions.push(act('Copy quote', async () => {
          await navigator.clipboard.writeText(c.quote + '\n' + r.name + ' · ' + c.where);
          toast('Copied the quote and location.');
        }, 'quiet'));
      }
      if (!t.sample && r.state === 'ready') {
        actions.push(act('Show in folder', () => ask('show', { id: t.id, row: r.id }), 'quiet'));
        if (hasGap(r) && !state.running) actions.push(state.canAsk
          ? button('Review excerpts for gaps', () => review(t, r, apply), 'flow')
          : button('Set up optional AI help', () => go('settings')));
      }
      proof.replaceChildren(...children, line(...actions));
    }
    function paint() {
      const query = search.value.trim().toLowerCase();
      const rows = t.rows.filter((r) => (!only || flagged(r)) && (!query || [r.name, ...r.cells.map((c) => c?.value || '')].some((s) => s.toLowerCase().includes(query))));
      const value = (r) => sort === -1 ? r.name : r.cells[sort]?.value;
      if (sort !== null) rows.sort((a, b) => !value(a) || !value(b) ? Number(!value(a)) - Number(!value(b)) :
        value(a).localeCompare(value(b), undefined, { numeric: true, sensitivity: 'base' }) * (ascending ? 1 : -1));
      filter.setAttribute('aria-pressed', String(only));
      count.textContent = plural(rows.length, 'row');
      const shown = rows.find((r) => r.id === chosen) || rows[0];
      if (shown) chosen = shown.id;
      const focus = grid.contains(document.activeElement) && document.activeElement.dataset.place;
      const { scrollTop, scrollLeft } = grid;
      function heading(text, i) {
        return h('th', { scope: 'col', 'aria-sort': sort === i && (ascending ? 'ascending' : 'descending') },
          h('button', { 'data-place': 'sort' + i, onclick: () => {
            ascending = sort !== i || !ascending; sort = i; paint();
          } }, text, sort === i && (ascending ? ' ↑' : ' ↓')));
      }
      const row = (r, y) => h('tr', {}, h('th', { scope: 'row' }, r.name, r.warning && h('small', {}, r.state === 'failed' ? 'Unreadable' : 'Check source')),
        ...r.cells.map((c, x) => {
          const selected = chosen === r.id && x === index;
          const badge = c?.checked ? 'Checked' : c?.conflict ? 'Multiple values' : c?.origin === 'ai' ? 'AI' : '';
          const text = c?.value || ({ pending: 'Waiting', failed: 'Unreadable' }[r.state] || 'Missing');
          const key = y + '-' + x;
          const b = h('button', { class: 'ev-cell', 'data-place': key, tabindex: selected ? '0' : '-1',
            'data-gap': !c && r.state !== 'pending', 'aria-pressed': String(selected),
            'aria-label': [t.fields[x], r.name, text, badge].filter(Boolean).join(', '),
            onclick: () => {
              chosen = r.id; index = x;
              const was = grid.querySelector('.ev-cell[aria-pressed=true]');
              if (was) { was.tabIndex = -1; was.setAttribute('aria-pressed', 'false'); }
              b.tabIndex = 0; b.setAttribute('aria-pressed', 'true');
              inspect(r);
            },
            onkeydown: (e) => {
              const next = { ArrowUp: [y - 1, x], ArrowDown: [y + 1, x], ArrowLeft: [y, x - 1], ArrowRight: [y, x + 1], Home: [y, 0], End: [y, r.cells.length - 1] }[e.key];
              if (!next) return;
              e.preventDefault();
              const target = grid.querySelector('[data-place="' + next.join('-') + '"]');
              if (target) { target.focus(); target.click(); }
            },
          }, text, badge && h('small', {}, badge));
          return h('td', {}, b);
        }));
      grid.replaceChildren(rows.length ? h('table', { 'aria-label': t.name },
        h('thead', {}, h('tr', {}, heading('Document', -1), ...t.fields.map(heading))),
        h('tbody', {}, ...rows.map(row))) : note(only ? 'No matching rows need attention.' : 'No matching rows.'));
      grid.scrollTop = scrollTop; grid.scrollLeft = scrollLeft;
      if (focus) grid.querySelector('[data-place="' + focus + '"]')?.focus({ preventScroll: true });
      inspect(shown);
    }
    show(t.id, head(t.name, t.sample ? 'Example only. Select a value to inspect its source.' : 'Select a cell or use the arrow keys to read its source.', button('All tables', home)),
      h('div', { class: 'card ev-board' }, progress, tools, line(search, filter, count), grid, proof));
    // Home's Back and Forward labels remain accessible after leaving this protected page.
    detail?.({ title: t.sample ? 'Example' : 'Saved comparison', key: t.id || 'sample', close: home, open: () => t.sample ? board(sample()) : load(t.id) });
    draw();
  }
  on((event) => {
    if (gone) return;
    if (event.stopped) endBox();
    if (!event.id || screen === 'compose') return;
    const current = version;
    if (refreshTimer && !event.finished && !event.removed) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(async () => {
      refreshTimer = null;
      if (gone || current !== version) return;
      try {
        const view = await ask('view', { id: screen });
        if (gone || current !== version) return;
        if (screen === 'home') { state = view; home(); }
        else if (screen) updateTable?.(view);
      } catch (e) { if (!gone) toast(e.message); }
    }, event.finished || event.removed ? 0 : 200);
  });
  if (open === 'sample') board(sample());
  else if (open) await load(open);
  else if (state.table) board(state.table);
  else home();
  el.append(shell, status);
  function leave() {
    if (gone) return;
    gone = true;
    clearTimeout(refreshTimer);
    endBox();
    shell.replaceChildren();
    window.removeEventListener('pagehide', leave);
    call('leave', session).catch(() => {});
  }
  window.addEventListener('pagehide', leave);
  return leave;
}
