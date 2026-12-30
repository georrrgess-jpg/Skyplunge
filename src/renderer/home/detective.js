// A private visit. The renderer sees the profile and checked aggregates, never
// the source rows. Only the dedicated preview button can authorize a model call.
import { desk, plural, price } from './desk.js';
import { ICONS } from '../icons.js';

export async function mount(el, { call, on, ui }) {
  const { h, button, note, fold, field } = ui;
  const id = await call('enter'), ask = (name, data) => call(name, { id, data });
  const board = desk(el, ui, { title: 'Number Detective', steps: ['Choose files', 'Ask a question', 'Check the answer'], stop: () => ask('stop') });
  el.classList.add('nd');
  let state = await ask('view'), left = false, draft = '', folder = '', preview = null, queued = '';
  const line = (...kids) => h('div', { class: 'nd-line' }, ...kids);
  const stack = (...kids) => h('div', { class: 'nd-stack' }, ...kids);
  const panel = (...kids) => h('section', { class: 'card nd-stack' }, ...kids);
  const title = (text) => h('h2', {}, text);
  const small = (text) => h('small', {}, text);
  const name = (id) => state.report.tables.flatMap((t) => t.fields).find((f) => f.id === id)?.name;
  const format = (n) => n.toLocaleString('en-US');
  const number = (n, text) => h('div', { class: 'nd-value' }, h('strong', {}, format(n)), small(text));
  async function act(kind, data, message) {
    if (left || board.busy) return;
    const got = await board.work(message || 'Checking the numbers…', () => ask(kind, data));
    if (left || !got) return;
    preview = got.preview;
    if (!preview) {
      state = got;
      if (['confirm', 'ask', 'repeat', 'reset'].includes(kind)) draft = '';
      if (kind === 'reset') folder = '';
    }
    draw();
    if (preview) el.querySelector('.nd-consent')?.focus();
    else if (kind === 'save') board.say('Question saved for the next set of files.', 'good');
    else if (kind === 'remove') board.say('Saved question removed.', 'good');
    else if (state.answer) el.querySelector('.nd-answer')?.focus();
  }
  const load = (data) => act('open', data, 'Reading the files and matching columns on this PC…');
  const askText = (text, model = false) => { draft = text; return act('ask', { text, model }); };
  const sample = () => load({ sample: true });
  function choose() {
    const path = h('input', { class: 'input', type: 'text', autocomplete: 'off', placeholder: 'C:\\Reports\\April', value: folder,
      oninput: (e) => { folder = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter' && folder.trim()) load({ path: folder.trim() }); } });
    const drop = ui.drop({ title: 'Drop spreadsheets here', text: 'CSV, TSV, XLSX and XLSM · up to 16 files and 16 MB together',
      many: true, sign: ICONS.detective || ICONS.page,
      take: (files) => {
        const paths = window.bobApi.paths(files);
        if (!paths.length || paths.length !== files.length) throw Error('Save your files on this PC, then drop them here.');
        return load({ files: paths });
      },
      acts: [button('Choose folder', () => load({ folder: true }))],
    });
    const miniature = h('div', { class: 'nd-mini', 'aria-hidden': 'true' }, ...[42, 78, 65, 91, 55, 100].map((height) => {
      const bar = h('i'); bar.style.height = height + '%'; return bar;
    }));
    const typePath = fold('Enter a folder path', field('Folder on this PC', path, 'I read spreadsheets directly inside this folder, skipping subfolders.'),
      button('Open folder', () => load({ path: folder.trim() })));
    typePath.open = !!folder;
    return [drop, typePath, note('Files stay on this PC. I’ll show you exactly what would go to AI and ask first.', 'safe'),
      ui.example({ art: miniature, title: 'Which region had the highest sales?', text: 'Try nine orders and a separate customer list. Then say “Only 2026” or “Without returns”.', open: sample })];
  }
  function saved() {
    if (!state.saved.length) return;
    return panel(title('Questions to use again'), small('Choose fresh files with matching headings first. The question runs again here for free.'),
      ...state.saved.map((x) => ui.row({ title: x.name, sub: new Date(x.at).toLocaleDateString(), acts: [
        state.report && button('Ask again', () => act('repeat', { id: x.id })),
        ui.sure('Remove', 'Remove this saved question?', 'Remove question', () => act('remove', { id: x.id })),
      ].filter(Boolean) })));
  }
  function auditDetails(issues, skipped) {
    return [
      ...issues.map((x) => small(x.source + ' · row ' + x.row + ' · ' + x.reason)),
      ...skipped.map((s) => small('Skipped ' + s)),
    ];
  }
  function profile() {
    const { tables, links, skipped } = state.report;
    const sources = tables.flatMap((t) => t.sources), missed = tables.reduce((n, t) => n + t.excluded, 0);
    const pairs = links.filter((x, i) => !links.slice(0, i).some((prev) => x.left === prev.right && x.right === prev.left && (prev.unique || !x.unique)));
    return panel(line(h('div', { class: 'nd-metrics' }, number(sources.length, 'Sources'),
      number(tables.reduce((n, t) => n + t.rows, 0), 'Usable rows'), number(tables.reduce((n, t) => n + t.fields.length, 0), 'Columns'),
      number(missed, 'Rows left out'))),
      (missed || skipped.length) ? note('Check the exclusions below before using this answer.', 'tip') : null,
      ...tables.flatMap((t) => t.notes || []).slice(0, 8).map((s) => note(s, 'wait')),
      tables.some((t) => t.sources.length > 1) && note('I stacked tables with the same headings. Check for overlapping time periods or repeated files.', 'tip'),
      fold('Files, columns and matches', ...tables.map((t) => stack(h('b', {}, t.sources.map((s) => s.source).join(' + ')),
        line(...t.fields.map((f) => h('span', { class: 'nd-tag' }, f.name, small(f.kind + (f.unit ? ' · ' + f.unit : '') + (f.missing ? ' · ' + f.missing + ' blank' : ''))))),
        ...auditDetails(t.issues, []))),
      ...pairs.map((l) => small(name(l.left) + ' ↔ ' + name(l.right) + ' · ' + l.shared + ' of ' + l.distinct + ' keys match' + (l.unique ? '' : ' · duplicate lookup keys'))),
      ...auditDetails([], skipped), small('I show the first 16 damaged rows per table. For Excel, I read saved values and skip hidden sheets. Formulas and macros never run.')));
  }
  function compose() {
    const box = h('input', { class: 'input', type: 'text', maxlength: '400', placeholder: state.answer ? 'Refine the answer or ask something new' : state.suggestions[0] || 'Count rows',
      value: draft, autocomplete: 'off', oninput: (e) => { draft = e.target.value; },
      onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) askText(box.value); } });
    const suggestions = state.answer ? ['Clear filters', ...state.suggestions.filter((s) => s !== state.question)] : state.suggestions;
    return panel(field('Your question', box), line(button('Ask', () => askText(box.value), 'main'),
      state.cloud && button('Preview AI request', () => askText(box.value, true), 'quiet')),
      small('These suggestions run on this PC. Other questions may need one approved AI call.'),
      line(...suggestions.map((s) => button(s, () => askText(s)))));
  }
  function consent() {
    const { body, id, held = [] } = preview;
    const card = panel(title('Check what would leave this PC'),
      small('One paid request to OpenAI. @0, @1 and similar marks stand for words or numbers I kept here. The examples are invented. Check the headings for private information.'),
      held.length ? note('Not sent, not even by name: ' + held.map((f) => '“' + f.name + '” (' + f.why + ')').join(', ') + '. OpenAI only sees ' + held.map((f) => f.id).join(', ') +
        '. Ask about ' + (held.length > 1 ? 'these columns' : 'this column') + ' with a question that runs on this PC, such as “Count rows by ' + held[0].name + '”.', 'safe') : null,
      h('pre', { class: 'nd-packet', tabindex: '0', 'aria-label': 'Exact data for OpenAI' }, JSON.stringify(body, null, 2)),
      line(button('Send once and calculate', () => act('confirm', { id }, 'Writing one query and checking it here…'), 'main'),
        button('Keep it local', () => { preview = null; ask('cancel').catch(() => {}); draw(); })));
    card.classList.add('nd-consent');
    card.tabIndex = -1;
    return card;
  }
  function chart(a) {
    const rows = a.series, hi = Math.max(0, ...rows.map((r) => r.result)), lo = Math.min(0, ...rows.map((r) => r.result));
    const span = hi - lo || 1, zero = -lo / span;
    const bars = h('div', { class: 'nd-plot', 'aria-hidden': 'true' }, ...rows.slice(0, 12).map((r) => {
      const bar = h('i', { class: r.result < 0 ? 'nd-negative' : '' });
      bar.style.left = (zero + Math.min(0, r.result) / span) * 100 + '%';
      bar.style.width = Math.abs(r.result) / span * 100 + '%';
      const track = h('div', { class: 'nd-track' }, bar);
      track.style.setProperty('--nd-zero', zero * 100 + '%');
      return h('div', { class: 'nd-bar' }, h('span', { dir: 'auto' }, r.label), track, h('strong', {}, r.display));
    }));
    const table = h('table', {}, h('thead', {}, h('tr', {}, ...[a.group || 'Measure', 'Rows', a.title].map((s) => h('th', { scope: 'col' }, s)))),
      h('tbody', {}, ...rows.map((r) => h('tr', {}, h('th', { scope: 'row', dir: 'auto' }, r.label), h('td', {}, format(r.n)), h('td', {}, r.display)))));
    return [bars, (rows.length > 12 || rows.length < a.groups) && small('Showing ' + Math.min(12, rows.length) + ' of ' + a.groups + ' groups. The table shows ' + rows.length + '.'),
      fold('View as a table', h('div', { class: 'nd-scroll', tabindex: '0', role: 'region', 'aria-label': 'Answer data' }, table))];
  }
  function evidence(a) {
    return fold('How I got this',
      stack(h('b', {}, a.title + (a.group ? ' by ' + a.group : '')), ...a.sources.map((s) => small(s.source + ' · headings in row ' + s.header + ' · ' + format(s.rows) + ' rows · ' + s.excluded + ' left out')),
        ...a.joins.map((j) => stack(h('b', {}, name(j.left) + ' → ' + name(j.right)),
          small('Before and after joining · ' + j.before.n + ' → ' + j.after.n + ' rows · ' + format(j.before.total) + ' → ' + format(j.after.total) + ' total'),
          small(format(j.unmatched) + ' rows had no match. I kept these as blanks.'))),
        small(a.filters.length ? 'Filters · ' + a.filters.join(' · ') : 'All matching rows, no filters'),
        small(plural(a.excluded, 'damaged row') + ' left out. Filters or missing measurements removed ' + plural(a.filtered, 'row') + '.'),
        ...auditDetails(a.issues, a.skipped), small(a.cost ? 'One request cost ' + price(a.cost) + '.' : 'Calculated on this PC for free.')));
  }
  function result() {
    const a = state.answer;
    const card = panel(line(h('span', { class: 'nd-stamp' }, 'Checked on this PC'), small(plural(a.rows, 'row') + ' · ' + plural(a.joins.length, 'join'))),
      title(state.question), h('p', { class: 'nd-headline', role: 'status' }, a.headline),
      a.filters.length ? small(a.filters.join(' · ')) : null, ...(a.notes || []).map((s) => note(s, 'wait')),
      ...chart(a), evidence(a),
      line(button('Save question', () => act('save')), small('Keep the question and its filters encrypted. Choose the files again next time.')));
    card.tabIndex = -1;
    card.classList.add('nd-answer');
    return card;
  }
  function draw() {
    const active = !!state.report;
    board.show({ at: active ? state.answer ? 3 : 2 : 1,
      text: active ? 'Ask for a total, average or breakdown. Check every step below.' : 'Ask across spreadsheets. Keep every row on your PC.',
      act: active && button('New files', () => act('reset'), 'quiet') },
    ...(preview ? [consent()] : active ? [state.answer && result(), compose(), profile(), saved()] : [...choose(), saved()]));
    if (active && queued && !preview) { const q = queued; queued = ''; void askText(q); }
  }
  function wish(text) {
    if (!text || board.busy || preview) return;
    if (!state.report) {
      if (/^(?:folder )?[A-Za-z]:[\\/]/i.test(text)) folder = text.replace(/^folder /i, '');
      else queued = text;
      draw();
    } else if (/^save (?:this|the) question$/i.test(text)) void act('save');
    else void askText(text);
  }
  on((event) => {
    if (event.expired) {
      left = true;
      state = preview = null;
      board.show({}, note('Your account changed. Open Number Detective again.', 'tip'));
    } else if (event.idle || event.closed) {
      if (left) return;
      state = { saved: state.saved };
      preview = null;
      draw();
      board.say(event.idle ? 'I released the files after five minutes. Choose them again when you’re ready.' : 'I closed the files. Choose them again to continue.', 'good');
    } else if (event.refresh) void act('view');
    else if (event.wish) wish(event.wish);
  });
  if (state.wish) wish(state.wish); else draw();
  // Reading a long table or composing a question still counts as using the page.
  let touched = 0;
  const activity = (event) => {
    if (left || !event.isTrusted || !state?.report || Date.now() - touched < 15000) return;
    touched = Date.now();
    ask('active').catch(() => {});
  };
  const events = ['pointerdown', 'keydown', 'wheel'];
  events.forEach((name) => el.addEventListener(name, activity, { passive: true }));
  return () => {
    left = true;
    events.forEach((name) => el.removeEventListener(name, activity));
    state = preview = null;
    call('leave', id).catch(() => {});
  };
}
