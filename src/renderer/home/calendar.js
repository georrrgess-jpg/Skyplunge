// The private calendar lives entirely inside Home. Dates are local wall days,
// including the week when the clocks change. A visit owns all pending reads.
const pad = (n) => String(n).padStart(2, '0');
const key = (d) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
const date = (day) => new Date(day + 'T12:00:00');
const shifted = (day, n) => { const d = date(day); d.setDate(d.getDate() + n); return key(d); };
const first = () => {
  const locale = new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale);
  return (locale.getWeekInfo?.() || locale.weekInfo)?.firstDay === 1 ? 1 : 0;
};
const label = (day, format) => date(day).toLocaleDateString([], format);
const longDay = (day) => label(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDay = (day) => label(day, { month: 'short', day: 'numeric' });
const clock = (when) => new Date(when).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const colors = ['blue', 'teal', 'green', 'gold', 'orange', 'rose', 'purple'];
const repeats = { once: 'Doesn’t repeat', daily: 'Daily', weekdays: 'Weekdays', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };
const alerts = [['', 'No reminder'], [0, 'At the start'], [5, '5 minutes before'], [10, '10 minutes before'], [15, '15 minutes before'],
  [30, '30 minutes before'], [60, '1 hour before'], [1440, '1 day before']];
const span = (e) => !e.time ? 'All day' : clock(e.start) + (e.minutes ? ' – ' + clock(e.start + e.minutes * 60000) +
  (key(new Date(e.start + e.minutes * 60000)) !== key(new Date(e.start)) ? ' (+1 day)' : '') : '');

export async function mount(el, { call, on, ui }) {
  const { h, icon } = ui, visit = await call('enter');
  const ask = (what, data) => call(what, { id: visit, data });
  const btn = (text, fn, cls = '', attrs = {}) => h('button', { type: 'button', class: cls, onclick: fn, ...attrs }, text);
  const field = (text, node) => h('label', { class: 'cal-field' }, h('span', {}, text), node);
  const input = (type, value, attrs = {}) => h('input', { type, class: 'input', autocomplete: 'off', value, ...attrs });
  const select = (values, value) => {
    const node = h('select', { class: 'input' }, values.map(([v, text]) => h('option', { value: String(v) }, text)));
    node.value = String(value);
    return node;
  };
  const plus = () => icon('M12 5v14M5 12h14');
  const weekStart = first();
  let state, day, mode, remote = [], tasks = false, linked = false, drag, today = key(new Date());
  let closed = false, popup, confirmation, request = 0, busy = false, timer;
  el.classList.add('calendar-page');
  const note = h('p', { class: 'cal-note', role: 'status', hidden: true });
  function say(message) {
    if (closed) return;
    note.textContent = message || '';
    note.hidden = !message;
  }
  const search = input('search', '', { placeholder: 'Find a local event', 'aria-label': 'Find a local event', oninput: () => render() });
  const jump = input('date', '', { 'aria-label': 'Go to date', min: '1001-01-01', max: '9998-12-31',
    onchange: () => { if (jump.value && jump.checkValidity()) navigate(jump.value); } });
  const month = h('h2', { 'aria-live': 'polite' });
  const board = h('div', { class: 'cal-board' });
  const options = h('div', { class: 'cal-options' });
  const current = h('time', { class: 'cal-now' });
  const stamp = h('div', { class: 'cal-stamp', 'aria-hidden': 'true' });
  const modes = h('div', { class: 'cal-modes', role: 'group', 'aria-label': 'Calendar view' },
    ['month', 'week', 'agenda'].map((m) => btn(cap(m), () => navigate(day, m), '', { 'data-mode': m })));
  const head = h('header', { class: 'cal-head' }, stamp, h('div', {}, h('h1', { tabindex: '-1' }, 'Calendar'), current),
    btn([plus(), 'New event'], () => edit(), 'btn cal-new'));
  const controls = h('div', { class: 'cal-controls' }, h('div', { class: 'cal-arrows' },
    btn(icon('M15 5l-7 7 7 7'), () => step(-1), 'btn', { 'aria-label': 'Previous period' }),
    btn('Today', () => navigate(today), 'btn'),
    btn(icon('M9 5l7 7-7 7'), () => step(1), 'btn', { 'aria-label': 'Next period' })),
    month, modes);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone?.replaceAll('_', ' ') || 'Local time';
  const quick = h('div', { class: 'cal-toolbar' }, search, jump);
  const settings = h('details', { class: 'cal-settings' }, h('summary', {}, 'Colors & calendars'), options);
  function tick() {
    const now = new Date(), actual = key(now);
    if (today !== actual) {
      const follow = day === today && !popup && !search.value;
      today = actual;
      if (follow) navigate(actual);
      else render();
    }
    stamp.replaceChildren(h('span', {}, label(today, { month: 'short' })), h('b', {}, now.getDate()));
    current.textContent = label(today, { weekday: 'long' }) + ' · ' + clock(now) + ' · ' + zone;
  }
  function step(n) {
    if (mode !== 'month') return navigate(shifted(day, (mode === 'week' ? 7 : 30) * n));
    const d = date(day), target = d.getMonth() + n;
    d.setMonth(target, Math.min(d.getDate(), new Date(d.getFullYear(), target + 1, 0).getDate()));
    navigate(key(d));
  }
  function swatches(name, value, change) {
    const group = h('div', { class: 'cal-swatches', role: 'group', 'aria-label': name });
    for (const color of colors) group.append(btn(icon('M5 12l5 5 9-10'), () => {
      for (const node of group.children) node.setAttribute('aria-pressed', String(node.dataset.hue === color));
      change(color);
    }, 'cal-swatch', { 'aria-label': cap(color), title: cap(color), 'data-hue': color, 'aria-pressed': String(color === value) }));
    return group;
  }
  function preferences() {
    const tick = (label, checked, change) => h('label', { class: 'cal-tick' },
      h('input', { type: 'checkbox', checked, onchange: (e) => { change(e.target.checked); refresh(); } }), label);
    options.replaceChildren(h('div', {}, h('strong', {}, 'Calendar color'), swatches('Calendar color', state.color,
      (color) => mutate('color', { color }, 'Color changed.'))),
    h('div', { class: 'cal-sources' }, h('strong', {}, 'Show alongside my events'),
      state.tasks && tick('Upcoming tasks', tasks, (on) => { tasks = on; }),
      state.linked && tick('Connected calendars (read only)', linked, (on) => { linked = on; }),
      h('p', {}, 'Local events stay on this PC. Only your own calendar changes here.')),
    btn('Clear local calendar', () => confirm('Clear local calendar?', 'Delete every local event and reminder in this calendar and reset its color?', 'Clear calendar',
      () => mutate('clear', {}, 'Local calendar cleared.')), 'btn danger', { disabled: !state.items.length && state.color === 'blue' }));
  }
  function confirm(title, text, action, yes) {
    if (confirmation) return;
    confirmation = ui.dialog({ title, text, immediate: true, acts: (close) => ui.acts({
      other: btn('Cancel', () => close(), 'btn'), main: btn(action, () => { close(); yes(); }, 'btn danger'),
    }), onclose: () => { confirmation = null; } });
  }
  async function mutate(what, data, message, error, revision = state.revision) {
    if (busy || closed) return;
    busy = true;
    try {
      await ask(what, { revision, ...data });
      if (closed) return;
      popup?.();
      search.value = '';
      if (data.item) day = data.item.day;
      say(message);
      await refresh();
    } catch (e) {
      if (closed) return;
      if (error?.isConnected) { error.textContent = e.message; error.focus(); }
      else say(e.message);
    } finally { busy = false; }
  }
  function edit(item = {}, selected = day) {
    if (closed || popup || busy) return;
    const revision = state.revision, series = item.repeat && item.repeat !== 'once';
    let color = item.color || state.color;
    const title = input('text', item.title || '', { required: true, maxlength: 180, name: 'title', placeholder: 'What’s happening?' });
    const when = input('date', item.day || selected, { required: true, min: '1001-01-01', max: '9998-12-31', name: 'day' });
    const now = new Date(), hour = selected === today ? Math.min(now.getHours() + 1, 23) : 9;
    const start = input('time', item.time || pad(hour) + ':00', { required: true, name: 'time' });
    const duration = input('number', item.time ? item.minutes : 60, { min: 1, max: 1440, required: true, name: 'minutes' });
    const all = h('input', { type: 'checkbox', checked: item.time === '', onchange: update });
    const repeat = select(Object.entries(repeats), item.repeat || 'once');
    const until = input('date', item.until || '', { min: when.value, max: '9998-12-31' });
    const place = input('text', item.place || '', { maxlength: 240, name: 'place', placeholder: 'Optional' });
    const notes = h('textarea', { class: 'input', rows: 2, maxlength: 4000, name: 'notes', placeholder: 'Optional' }, item.notes || '');
    const alert = select(alerts, item.alert ?? '');
    const error = h('p', { role: 'alert', tabindex: '-1', class: 'cal-error' });
    const hint = h('p', { class: 'cal-hint' });
    function update() {
      start.disabled = duration.disabled = all.checked;
      until.disabled = repeat.value === 'once';
      until.min = when.value;
      const before = alert.value !== '' && !all.checked &&
        +new Date(when.value + 'T' + start.value) - Number(alert.value) * 60000 < Date.now() && repeat.value === 'once';
      hint.textContent = (series ? 'Edits apply to the whole series. ' : '') + (alert.value === '' ? 'Saved locally. No invitations will be sent.' :
        before ? 'That reminder time has passed.' : 'Reminders work while Bob is running.' + (all.checked ? ' All-day events use 9 AM.' : ''));
    }
    const form = h('form', { class: 'cal-form', oninput: update, onsubmit: (e) => {
      e.preventDefault();
      mutate('save', { item: { id: item.id, title: title.value, day: when.value, time: all.checked ? '' : start.value, minutes: all.checked ? 1440 : Number(duration.value),
        repeat: repeat.value, until: until.disabled ? '' : until.value, alert: alert.value === '' ? null : Number(alert.value),
        place: place.value, notes: notes.value, color } }, 'Event saved.', error, revision);
    } }, field('Event name', title),
    h('div', { class: 'cal-pair' }, field(series ? 'First date' : 'Date', when), h('label', { class: 'cal-tick' }, all, 'All day')),
    h('div', { class: 'cal-pair' }, field('Start', start), field('Duration (minutes)', duration)),
    h('div', { class: 'cal-pair' }, field('Repeat', repeat), field('Until (optional)', until)),
    h('div', { class: 'cal-pair' }, field('Reminder', alert), field('Location', place)),
    field('Notes', notes), h('div', { class: 'cal-choice' }, 'Event color', swatches('Event color', color, (v) => { color = v; })), hint, error);
    update();
    popup = ui.dialog({ title: item.id ? series ? 'Edit series' : 'Edit event' : 'New event', first: title, body: form, immediate: true,
      acts: (close) => ui.acts({
        away: item.id && btn('Delete', () => confirm(series ? 'Delete series?' : 'Delete event?',
          series ? 'Delete every occurrence and reminder for this series?' : 'Delete this event and its reminder?',
          series ? 'Delete series' : 'Delete event', () => mutate('remove', { id: item.id }, 'Event deleted.', error, revision)), 'btn danger'),
        other: btn('Cancel', () => close(), 'btn'), main: btn(series ? 'Save series' : 'Save event', () => form.requestSubmit(), 'btn main'),
      }), onclose: () => { popup = null; } });
  }

  function draggable(item) {
    if (item.source || item.repeat !== 'once') return {};
    return { draggable: true, ondragstart: (e) => {
      drag = item;
      // No event text in a drop outside Bob.
      e.dataTransfer.setData('application/x-bob-date', 'move');
      e.dataTransfer.effectAllowed = 'move';
    }, ondragend: () => { drag = null; for (const n of board.querySelectorAll('.cal-over')) n.classList.remove('cal-over'); } };
  }
  function target(selected) {
    return {
      ondragover: (e) => { if (drag) { e.preventDefault(); e.currentTarget.classList.add('cal-over'); } },
      ondragleave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('cal-over'); },
      ondrop: (e) => {
        e.preventDefault();
        e.currentTarget.classList.remove('cal-over');
        if (!drag || drag.day === selected) return;
        const item = { ...drag, day: selected };
        drag = null;
        mutate('save', { item }, 'Moved to ' + longDay(selected) + '.');
      },
    };
  }
  function card(item) {
    const meta = [item.source, item.place, item.repeat && item.repeat !== 'once' && repeats[item.repeat],
      item.alert != null && 'Reminder'].filter(Boolean);
    const children = [h('time', {}, span(item)), h('strong', {}, item.title),
      meta.length > 0 && h('small', {}, meta.join(' · '))];
    const attrs = { 'data-hue': item.color, ...draggable(item) };
    return item.source ? h('div', { class: 'cal-card', ...attrs }, children) :
      btn(children, () => edit(item), 'cal-card', { ...attrs, title: item.repeat === 'once' ? 'Edit or drag to another day' : 'Edit series' });
  }
  function section(selected, items) {
    return h('section', { class: 'cal-day', ...target(selected) },
      h('div', { class: 'cal-day-head' }, h('div', {}, h('p', {}, selected === today ? 'Today' : label(selected, { weekday: 'long' })),
        h('h3', {}, label(selected, { month: 'long', day: 'numeric' }))),
      btn(plus(), () => edit({}, selected), 'btn', { 'aria-label': 'Add event on ' + longDay(selected) })),
      items.length ? items.map(card) : h('p', { class: 'cal-empty' }, 'No events scheduled.'));
  }
  function cell(selected, items) {
    const current = selected === day, here = selected === today, n = date(selected);
    const move = (e) => {
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (!by) return;
      e.preventDefault();
      navigate(shifted(selected, by), mode, true);
    };
    const hit = btn(h('span', {}, n.getDate()), () => navigate(selected, mode, true), 'cal-number', {
      tabindex: current ? '0' : '-1', 'data-date': selected, 'aria-current': here ? 'date' : undefined, 'aria-pressed': String(current),
      'aria-label': longDay(selected) + ', ' + items.length + (items.length === 1 ? ' event' : ' events'), onkeydown: move,
    });
    const cls = ['cal-cell', here && 'cal-today', current && 'cal-selected', selected.slice(0, 7) !== day.slice(0, 7) && mode === 'month' && 'cal-out',
      [0, 6].includes(n.getDay()) && 'cal-weekend'].filter(Boolean).join(' ');
    return h('div', { class: cls, role: 'gridcell', 'aria-selected': String(current), ...target(selected) }, hit, items.slice(0, 2).map((e) => {
      const title = span(e) + ' · ' + e.title;
      return btn(e.title, () => e.source ? navigate(selected) : edit(e), 'cal-chip', {
        title, 'aria-label': title, 'data-hue': e.color, ...draggable(e),
      });
    }), items.length > 2 && h('span', { class: 'cal-more' }, '+' + (items.length - 2)));
  }
  function render() {
    if (closed || !state) return;
    el.dataset.hue = state.color;
    jump.value = day;
    for (const b of modes.children) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    const from = key(new Date(state.from));
    const days = Array.from({ length: state.count }, (_, n) => shifted(from, n));
    const agenda = mode === 'agenda', weekly = mode === 'week', query = search.value.trim().toLocaleLowerCase();
    const items = new Map(state.items.map((item) => [item.id, item]));
    const rows = [...state.dates.map(({ id, start }) => ({ ...items.get(id), start })), ...remote].sort((a, b) => a.start - b.start);
    const byDay = new Map(days.map((d) => [d, []]));
    for (const e of rows) byDay.get(key(new Date(e.start)))?.push(e);
    month.textContent = query ? 'Search results' : !agenda && !weekly ? label(day, { month: 'long', year: 'numeric' }) :
      shortDay(from) + ' – ' + shortDay(days.at(-1)) + ', ' + date(days.at(-1)).getFullYear();
    board.className = 'cal-board cal-' + (query ? 'results' : mode);
    if (query) {
      const matches = state.items.filter((item) => [item.title, item.place, item.notes].join(' ').toLocaleLowerCase().includes(query));
      matches.sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
      board.replaceChildren(...(matches.length ? matches.map((item) => h('section', { class: 'cal-result' },
        btn(longDay(item.day), () => navigate(item.day, 'month'), 'btn quiet'), card({ ...item, start: +new Date(item.day + 'T' + (item.time || '00:00')) }))) :
        [h('p', { class: 'cal-empty' }, 'No local events match your search.')]));
      return;
    }
    board.replaceChildren();
    if (!agenda) {
      const row = (children) => h('div', { role: 'row', class: 'cal-row' }, children);
      const grid = h('div', { class: 'cal-grid', role: 'grid', 'aria-label': 'Days. Use the arrow keys to move between dates.' },
        row(days.slice(0, 7).map((d) => h('span', { class: 'cal-dow', role: 'columnheader' }, label(d, { weekday: 'short' })))));
      for (let i = 0; i < days.length; i += 7) grid.append(row(days.slice(i, i + 7).map((d) => cell(d, byDay.get(d)))));
      board.append(grid);
    }
    if (!agenda && !weekly) {
      const selected = section(day, byDay.get(day));
      const soon = days.filter((d) => d > day && byDay.get(d).length).slice(0, 3);
      if (soon.length) selected.append(h('div', { class: 'cal-next' }, h('p', {}, 'Coming up'),
        soon.map((d) => btn([h('time', {}, shortDay(d)), h('span', {}, byDay.get(d)[0].title)], () => navigate(d)))));
      else if (!byDay.get(day).length) selected.append(h('div', { class: 'cal-tip' }, h('strong', {}, 'Try saying'),
        h('p', {}, '“Bob, add lunch with a friend tomorrow at noon.”')));
      board.append(selected);
    } else {
      const show = days.filter((d) => !agenda || byDay.get(d).length);
      board.append(...(show.length ? show.map((d) => section(d, byDay.get(d))) :
        [h('p', { class: 'cal-empty' }, 'No events in the next 30 days.')]));
    }
  }
  function navigate(selected, view = mode, focus = false) {
    if (selected < '1001-01-01' || selected > '9998-12-31') return;
    search.value = '';
    say('');
    day = selected;
    mode = view;
    refresh(focus);
  }
  async function refresh(focus = false) {
    const mine = ++request;
    try {
      const data = await ask('view', { day, mode, first: weekStart });
      if (closed || request !== mine) return;
      state = data;
      day = data.day;
      mode = data.mode;
      linked = linked && data.linked;
      tasks = tasks && data.tasks;
      remote = [];
      render();
      preferences();
      if (focus) board.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
      if (data.draft !== undefined) edit({ title: data.draft });
      if (!tasks && !linked) return;
      const extras = await ask('sources', { day, mode, first: weekStart, linked, tasks });
      if (closed || request !== mine) return;
      remote = extras.dates;
      if (extras.partial) say('Some connected calendars are unavailable or out of date.');
      const active = document.activeElement?.dataset.date;
      render();
      if (active) board.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
    } catch (e) { if (request === mine) say(e.message); }
  }
  function leave() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    confirmation?.();
    popup?.();
    state = drag = null;
    remote = [];
    el.replaceChildren();
    call('leave', visit).catch(() => {});
  }
  on((data) => {
    if (closed) return;
    if (data.expired) {
      leave();
      el.append(h('p', {}, 'Account changed. Reopen Calendar to continue.'));
    } else if (data.refresh) {
      search.value = '';
      refresh();
    } else if (data.reminder) say('Calendar reminder for ' + shortDay(data.reminder) + '.');
  });
  el.append(head, h('div', { class: 'cal-tools' }, quick, settings), controls, note, board,
    h('p', { class: 'cal-foot' }, 'On this PC · Select an event to edit it. Drag a one-time event to a different day to move it.'));
  tick();
  timer = setInterval(tick, 15000);
  await refresh();
  return leave;
}
