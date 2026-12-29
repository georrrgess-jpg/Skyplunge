// Compare tabs, links, documents or short lists. All external text is displayed literally.
export async function mount(el, { call, on, ui }) {
  const { h, button, note } = ui;
  const id = await call('enter'), ask = (name, data = {}) => call(name, { id, data });
  const line = h('div', { role: 'status' }), body = h('div', { class: 'ct-body' });
  let state = await ask('view'), busy = false, left = false, draft = '', expanded = false;
  let selected = new Set(), previously = '';
  const nameOf = (col) => col.cells.Name?.value || col.title;
  const small = (text) => h('small', {}, text);
  const stack = (...kids) => h('div', { class: 'ct-stack' }, ...kids);
  const strip = (...kids) => h('div', { class: 'ct-strip' }, ...kids);
  const card = (...kids) => h('section', { class: 'card ct-stack' }, ...kids);
  const heading = (text) => h('h2', {}, text);
  const say = (text, tone = 'tip') => line.replaceChildren(text ? note(text, tone) : '');
  async function work(op, data = {}) {
    if (busy || left) return;
    busy = true;
    const before = state.live.length;
    const wait = data.kind === 'tabs' ? 'Switch to the linked browser window you want to compare within 15 seconds.' :
      op === 'compare' ? 'Checking the selected sources. If the browser asks for access, choose there.' : '';
    line.replaceChildren(wait ? strip(note(wait, 'wait'), button('Stop', () => ask('stop'), 'quiet')) : '');
    body.inert = true;
    try {
      state = await ask(op, data);
      if (left) return;
      if (op === 'add') draft = '';
      if (['load', 'compare', 'clear'].includes(op)) expanded = false;
      draw();
      say(op === 'save' ? 'Comparison saved on this PC.' : op === 'close' ? 'Confirmed ' + (before - state.live.length) + ' tab closures. Check any remaining tabs in your browser.' : '', 'good');
    } catch (e) { if (!left) say(e.message, 'bad'); }
    finally { body.inert = busy = false; }
  }
  const act = (title, op, data, style) => button(title, () => work(op, data), style);
  function picker() {
    const { groups, items } = state;
    const signature = items.map((i) => i.id).join(',');
    if (signature !== previously) {
      const first = groups.find((g) => g.ids.length > 1 && g.ids.some((key) => items.find((i) => i.id === key).active)) || groups.find((g) => g.ids.length > 1);
      selected = new Set((first?.ids || items.map((i) => i.id)).slice(0, 8));
      previously = signature;
    }
    const box = h('textarea', { class: 'input', rows: 3, maxLength: 30000, 'aria-label': 'Links or options, one per line', placeholder: 'Paste HTTPS links or type one option per line', oninput: () => { draft = box.value; } });
    box.value = draft;
    const add = card(heading(items.length ? 'Add another source' : 'Start with your options'),
      strip(act('Open tabs', 'add', { kind: 'tabs' }), act('Choose files', 'add', { kind: 'files' }), act('Copied links', 'add', { kind: 'clipboard' })),
      small('With your browser in front, say “compare my open tabs”. For a list, say “compare these options” followed by each one separated by “versus”.'),
      box, strip(button('Add to preview', () => work('add', { kind: 'list', text: draft })), small('Leave out private details.')));
    if (!items.length) return add;
    const count = h('strong'), go = button('Compare', () => work('compare', { ids: [...selected] }), 'flow');
    const boxes = new Map();
    function refresh() {
      count.textContent = selected.size + ' of 8 selected';
      go.disabled = selected.size < 2 || !state.cloud;
      for (const [key, input] of boxes) {
        input.checked = selected.has(key);
        input.disabled = !input.checked && selected.size >= 8;
      }
    }
    const sets = groups.map((group) => stack(strip(heading(group.name), button('Only these', () => { selected = new Set(group.ids.slice(0, 8)); refresh(); }, 'quiet')),
      ...group.ids.map((key) => {
        const item = items.find((v) => v.id === key);
        const box = h('input', { type: 'checkbox', onchange() { if (box.checked) selected.add(key); else selected.delete(key); refresh(); } });
        boxes.set(key, box);
        return h('label', { class: 'ct-item' }, box, h('span', { dir: 'auto' }, item.title, small([item.source, item.active && 'Front tab', item.permission === 'ask' && 'Needs browser permission'].filter(Boolean).join(' · '))));
      })));
    refresh();
    return [card(strip(heading('Choose what to compare'), count), ...sets,
      small('Only selected text goes to OpenAI, once. I read up to 12,000 characters per option. Nothing is bought or submitted.'),
      !state.cloud && note('Add a key in Settings to compare.', 'tip'), ui.acts({ away: act('Clear', 'clear', {}, 'quiet'), main: go })), add];
  }
  function rates({ units, fx }) {
    if (units.length < 2) return null;
    const target = h('select', { class: 'input', 'aria-label': 'Comparison currency' },
      ...units.map((unit) => h('option', { value: unit, selected: unit === fx?.unit }, unit)));
    const fields = stack();
    const update = () => {
      const unit = target.value;
      const inputs = units.filter((from) => from !== unit).map((from) => {
        const field = h('input', { type: 'number', class: 'input', inputmode: 'decimal', min: 0, step: 'any', required: true,
          'aria-label': 'Rate from ' + from + ' to ' + unit });
        if (fx?.unit === unit) field.value = String(fx.rates[from]);
        return { from, field };
      });
      const apply = () => work('rates', { fx: { unit, rates: Object.fromEntries(inputs.map(({ from, field }) => [from, field.valueAsNumber])) } });
      fields.replaceChildren(...inputs.map(({ from, field }) => strip(h('span', {}, '1 ' + from + ' ='), field, unit)),
        strip(button('Apply rates', apply), fx && act('Use original currencies', 'rates', { fx: null }, 'quiet')));
    };
    target.onchange = update;
    update();
    const summary = fx ? 'Your rates · ' + Object.entries(fx.rates).map(([from, rate]) => '1 ' + from + ' = ' + rate + ' ' + fx.unit).join(' · ') : 'Compare currencies with your own rates';
    return h('details', { class: 'ct-rates' }, h('summary', {}, summary),
      stack(small('Enter your own rates for this table. I use them offline for sorting and totals. Price alerts keep the original currency.'),
        strip('Compare in', target), fields));
  }
  function preferences(t) {
    const options = [], select = h('select', { class: 'input', 'aria-label': 'What matters most to you?' }, h('option', { value: '' }, 'Choose a priority'));
    const add = (label, data) => {
      const p = t.priority, chosen = p?.label === data.label && p.direction === data.direction && (p.value || '') === (data.value || '');
      select.append(h('option', { value: String(options.length), selected: chosen }, label));
      options.push(data);
    };
    for (const { label, numeric, direction, empty } of t.rows) {
      if (empty || ['Name', 'Availability'].includes(label)) continue;
      if (numeric) for (const d of [direction, direction === 'low' ? 'high' : 'low']) add((d === 'low' ? 'Lowest ' : 'Highest ') + label.toLowerCase(), { label, direction: d });
      else for (const value of new Set(t.columns.map((c) => c.cells[label]?.value).filter(Boolean))) add(label + ' · ' + value, { label, direction: 'match', value });
    }
    select.onchange = () => { if (select.value) work('choose', options[+select.value]); };
    const months = h('input', { type: 'number', class: 'input ct-months', min: 1, max: 120, 'aria-label': 'Months for the total', onchange: () => work('choose', { months: months.valueAsNumber }) });
    months.value = String(t.months);
    const best = t.columns.find((c) => c.id === t.best);
    return card(heading('What matters most to you?'), strip(select, t.rows.some((r) => r.label === 'Total') && h('label', {}, 'Over ', months, ' months')),
      rates(t),
      t.reason && h('div', { class: 'ct-choice' }, h('strong', { dir: 'auto' }, best ? nameOf(best) : 'No clear choice'), h('p', {}, t.reason)),
      small('Changing a priority or duration stays on this PC. Totals count listed charges, full billing periods and explicit minimum terms. Missing costs may change the result.'));
  }
  function grid(t) {
    const folded = t.rows.filter((r) => r.same);
    const head = h('tr', {}, h('th', { scope: 'col' }, 'Details'), ...t.columns.map((col) =>
      h('th', { scope: 'col', class: col.id === t.best ? 'ct-best' : '' },
        col.id === t.best && small('Top choice'), h('span', { dir: 'auto' }, nameOf(col)), small(col.source),
        col.sold && h('strong', { class: 'ct-out' }, 'Unavailable'),
        col.uncertain && small('Check extra fees'),
        state.live.length > 1 && state.live.includes(col.id) && act('Keep this tab', 'close', { id: col.id }, 'quiet'))));
    const row = ({ label }) => h('tr', {}, h('th', { scope: 'row' }, label === 'Total' ? 'Total · ' + t.months + ' mo' : label),
      ...t.columns.map((col) => {
        const cell = col.cells[label];
        if (!cell) return h('td', { 'aria-label': 'Unknown' });
        return h('td', { class: col.id === t.best ? 'ct-best' : '' }, h('details', { class: 'ct-cell', 'data-by': cell.by },
          h('summary', { dir: 'auto' }, cell.q?.text || cell.value, cell.original && small('Original · ' + cell.original), small(cell.by)),
          cell.factor && small('Your rate · 1 ' + cell.originalUnit + ' = ' + cell.factor + ' ' + t.fx.unit),
          cell.q?.text && cell.value !== cell.q.text && h('b', { dir: 'auto' }, cell.value),
          h('p', { dir: 'auto' }, cell.quote)));
      }));
    return stack(strip(heading('Differences first'), folded.length > 0 && button((expanded ? 'Hide' : 'Show') + ' matching or empty rows (' + folded.length + ')', () => { expanded = !expanded; draw(); }, 'quiet')),
      small('Open a value to check its source. “Seller” marks a provider’s claim and “Third party” marks an outside source. A blank means I couldn’t verify a value.'),
      h('div', { class: 'ct-scroll', tabindex: '0', role: 'region', 'aria-label': 'Options side by side' },
        h('table', {}, h('thead', {}, head), h('tbody', {}, ...t.rows.filter((r) => !r.same).map(row), ...(expanded ? folded.map(row) : [])))),
      state.live.length > 1 && small('“Keep this tab” asks before closing the other compared tabs. Pinned tabs and tabs playing audio stay open.'));
  }
  function results(t) {
    const { status, watchable, savedId } = state;
    const alerts = savedId && watchable.length > 0 && card(heading('Price drops'),
      small('While Bob runs, check these public pages without signing in every six hours. Only an unambiguous matching price triggers a notice.'),
      small(watchable.join(' · ')), strip(act(status.watching ? 'Stop price alerts' : 'Notify me of price drops', 'watch', { on: !status.watching })),
      status.watching && small(status.checked ? 'Last check ' + new Date(status.checked).toLocaleString() + ' · ' + status.seen + ' of ' + status.count + ' prices matched' : 'First check pending'),
      ...status.drops.map((d) => note(nameOf(t.columns.find((c) => c.id === d.id)) + ' · ' + d.was + ' → ' + d.price + ' · ' + new Date(d.at).toLocaleDateString(), 'good')));
    return [preferences(t), grid(t), ui.acts({ away: act('Start over', 'clear', {}, 'quiet'), main: act(savedId ? 'Save changes' : 'Save table', 'save', {}, 'flow') }), alerts];
  }
  function draw() {
    const saved = state.saved.length > 0 && card(heading('Saved on this PC'), ...state.saved.map((x) => strip(
      act(x.name + ' · ' + new Date(x.at).toLocaleString(), 'load', { id: x.id }), x.watching && small('Alerts on'), act('Delete', 'forget', { id: x.id }, 'quiet danger'))));
    body.replaceChildren(...[state.table ? results(state.table) : picker(), saved].flat().filter(Boolean));
  }
  on((event) => { if (event?.refresh) work('view'); });
  el.classList.add('ct');
  el.append(ui.head('Compare tabs', 'See the differences and check the words behind each value.'), line, body);
  draw();
  return () => { left = true; call('leave', id).catch(() => {}); };
}
