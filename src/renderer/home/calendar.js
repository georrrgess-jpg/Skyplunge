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
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const colors = ['blue', 'teal', 'green', 'gold', 'orange', 'rose', 'purple'];
const repeats = { once: 'Doesn’t repeat', daily: 'Daily', weekdays: 'Weekdays', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };
const alerts = [['', 'No reminder'], [0, 'At the start'], [5, '5 minutes before'], [10, '10 minutes before'], [15, '15 minutes before'],
  [30, '30 minutes before'], [60, '1 hour before'], [1440, '1 day before']];
const views = ['month', 'week', 'day', 'agenda'];
const defaults = { first: -1, mode: 'month', clock: 'auto', density: 'roomy', start: 9, end: 17, minutes: 60 };
const hm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
const lengthOf = (minutes) => [minutes >= 60 && Math.floor(minutes / 60) + 'h', minutes % 60 && (minutes % 60) + 'm'].filter(Boolean).join(' ') || '0m';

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
  let prefs = defaults;
  const clock = (when) => new Date(when).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit',
    ...(prefs.clock !== 'auto' && { hourCycle: prefs.clock === '24' ? 'h23' : 'h12' }) });
  const span = (e) => !e.time ? 'All day' : (e.continued ? 'Continues' : clock(e.start)) + (e.end || e.minutes ?
    ' – ' + clock(e.end || e.start + e.minutes * 60000) +
    (!e.continued && key(new Date(e.end || e.start + e.minutes * 60000)) !== key(new Date(e.start)) ? ' (+1 day)' : '') : '');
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
    views.map((m) => btn(cap(m), () => navigate(day, m), '', { 'data-mode': m, 'aria-keyshortcuts': m[0], title: cap(m) + ' view (' + m[0].toUpperCase() + ')' })));
  const landscape = icon('M0 78 Q48 30 103 55 T194 55 T310 31 T460 36 V120 H0Z',
    'M287 47a25 25 0 1 0 50 0a25 25 0 1 0 -50 0',
    'M0 78 Q62 44 116 73 T221 69 T329 60 T460 47 V120 H0Z',
    'M0 76 Q100 60 141 82 T280 84 T389 75 T460 76 V120 H0Z',
    'M172 34q8 -1 12 5q3 -8 12 -9M204 24q5 0 8 4q2 -5 9 -6M230 44q4 -1 7 3q1 -4 7 -5');
  landscape.setAttribute('viewBox', '0 0 460 112');
  landscape.setAttribute('preserveAspectRatio', 'none');
  const head = h('header', { class: 'cal-head' }, stamp, h('div', {}, h('h1', { tabindex: '-1' }, 'Calendar'), current),
    h('div', { class: 'cal-landscape', 'aria-hidden': 'true' }, landscape),
    btn([plus(), 'New event'], () => edit(), 'btn cal-new', { 'aria-keyshortcuts': 'n', title: 'New event (N)' }));
  const controls = h('div', { class: 'cal-controls' }, h('div', { class: 'cal-arrows' },
    btn(icon('M15 5l-7 7 7 7'), () => step(-1), 'btn', { 'aria-label': 'Previous period' }),
    btn('Today', () => navigate(today), 'btn'),
    btn(icon('M9 5l7 7-7 7'), () => step(1), 'btn', { 'aria-label': 'Next period' })),
    month, modes);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone?.replaceAll('_', ' ') || 'Local time';
  const quick = h('div', { class: 'cal-toolbar' }, search, jump, btn(icon('M3 5h18v14H3zM6 9h1m2 0h1m2 0h1m2 0h1m2 0h.1M6 12h1m2 0h1m2 0h1m2 0h1m2 0h.1M8 15h8'),
    shortcuts, 'btn cal-keys', { 'aria-label': 'Calendar shortcuts', title: 'Calendar shortcuts (?)' }));
  const settings = h('details', { class: 'cal-settings' }, h('summary', {}, 'Customize'), options);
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
  function step(n, focus = false, byMonth = false) {
    if (mode !== 'month' && !byMonth) return navigate(shifted(day, (mode === 'week' ? 7 : mode === 'day' ? 1 : 30) * n), mode, focus);
    const d = date(day), target = d.getMonth() + n;
    d.setMonth(target, Math.min(d.getDate(), new Date(d.getFullYear(), target + 1, 0).getDate()));
    navigate(key(d), mode, focus);
  }
  function shortcuts() {
    if (popup || closed) return;
    const hints = [['N', 'New event on the selected date'], ['T', 'Go to today'], ['M W D A', 'Month, week, day or agenda'],
      ['/', 'Search local events'], ['← ↑ ↓ →', 'Move between dates'], ['Home / End', 'First or last day of the week'],
      ['Page Up / Down', 'Previous or next period'], ['Shift + Page Up / Down', 'Previous or next year'], ['Enter', 'Open the selected day'], ['?', 'Calendar shortcuts']];
    popup = ui.dialog({ title: 'Calendar shortcuts', immediate: true, body: h('dl', { class: 'cal-shortcuts' },
      hints.flatMap(([keys, text]) => [h('dt', {}, h('kbd', {}, keys)), h('dd', {}, text)])),
    acts: (close) => ui.acts({ main: btn('Done', () => close(), 'btn main') }), onclose: () => { popup = null; } });
  }
  function keys(e) {
    if (closed || !state || !el.isConnected || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey ||
        popup || confirmation || document.querySelector('dialog[open], [role=menu]:not([hidden])') ||
        !(el.contains(e.target) || e.target === document.body)) return;
    if (e.target === search && e.key === 'Escape') {
      e.preventDefault();
      search.value = '';
      render();
      return;
    }
    if (e.target.closest('input, select, textarea, [contenteditable], .cal-settings')) return;
    const k = e.key.toLowerCase(), view = views.find((v) => k === v[0]);
    const page = ['PageUp', 'PageDown'].includes(e.key);
    if (e.shiftKey && k !== '?' && !page) return;
    if (!view && !page && !['n', 't', '/', '?'].includes(k)) return;
    e.preventDefault();
    if (e.repeat || busy) return;
    if (page) step((e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1), true, e.shiftKey);
    else if (k === '/') { search.focus(); search.select(); }
    else if (k === '?') shortcuts();
    else if (k === 'n') edit();
    else navigate(k === 't' ? today : day, view || mode, true);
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
    const picks = {};
    const pick = (id, name, values) => {
      const node = picks[id] = select(values, prefs[id]);
      node.name = id;
      return field(name, node);
    };
    const hours = Array.from({ length: 25 }, (_, n) => [n, clock(new Date(2020, 4, 10, n)) + (n === 24 ? ' (+1)' : '')]);
    const form = h('form', { class: 'cal-prefs', onsubmit: (e) => {
      e.preventDefault();
      const next = Object.fromEntries(Object.entries(picks).map(([k, node]) => [k, typeof defaults[k] === 'number' ? Number(node.value) : node.value]));
      if (next.end <= next.start) { say('Choose an end time later than the start.'); picks.end.focus(); return; }
      mutate('preferences', { prefs: next }, 'Calendar preferences saved.');
    } },
    pick('mode', 'Open Calendar in', views.map((v) => [v, cap(v)])),
    pick('first', 'Week starts on', [[-1, 'System default'], [1, 'Monday'], [0, 'Sunday']]),
    pick('clock', 'Time format', [['auto', 'System default'], ['12', '12-hour'], ['24', '24-hour']]),
    pick('density', 'Spacing', [['roomy', 'Comfortable'], ['compact', 'Compact']]),
    pick('start', 'Find time from', hours.slice(0, -1)), pick('end', 'Until', hours.slice(1)),
    pick('minutes', 'New event length', [15, 30, 45, 60, 90, 120].map((n) => [n, n + ' minutes'])),
    h('button', { class: 'btn main', type: 'submit' }, 'Save preferences'));
    const revision = state.revision;
    options.replaceChildren(form, h('div', {}, h('strong', {}, 'Calendar color'), swatches('Calendar color', state.color,
      (color) => mutate('color', { color }, 'Color changed.'))),
    h('div', { class: 'cal-sources' }, h('strong', {}, 'Show alongside my events'),
      state.tasks && tick('Upcoming tasks', tasks, (on) => { tasks = on; }),
      state.linked && tick('Connected calendars (read only)', linked, (on) => { linked = on; }),
      h('p', {}, 'Overlays are read-only and apply to this visit.')),
    btn('Clear local calendar', () => confirm('Clear local calendar?', 'Delete every local event and reminder and reset calendar preferences?', 'Clear calendar',
      () => mutate('clear', {}, 'Local calendar cleared.', null, revision)), 'btn danger', { disabled: !state.items.length && state.color === 'blue' && Object.keys(defaults).every((k) => prefs[k] === defaults[k]) }));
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
      if (what === 'clear') mode = 'month';
      say(message);
      await refresh();
    } catch (e) {
      if (closed) return;
      if (error?.isConnected) { error.textContent = e.message; error.focus(); }
      else say(e.message);
      if (what === 'color') preferences();
    } finally { busy = false; }
  }
  function edit(item = {}, selected = day) {
    if (closed || popup || busy) return;
    const revision = state.revision, series = item.repeat && item.repeat !== 'once';
    let color = item.color || state.color;
    const title = input('text', item.title || '', { required: true, maxlength: 180, name: 'title', placeholder: 'What’s happening?' });
    const when = input('date', item.day || selected, { required: true, min: '1001-01-01', max: '9998-12-31', name: 'day' });
    const now = new Date(), hour = selected === today ? Math.min(Math.max(prefs.start, now.getHours() + 1), 23) : prefs.start;
    const start = input('time', item.time || pad(hour) + ':00', { required: true, name: 'time' });
    const duration = input('number', item.time ? item.minutes : prefs.minutes, { min: 1, max: 1440, required: true, name: 'minutes' });
    const all = h('input', { type: 'checkbox', checked: item.time === '', onchange: update });
    const repeat = select(Object.entries(repeats), item.repeat || 'once');
    const until = input('date', item.until || '', { min: when.value, max: '9998-12-31' });
    const place = input('text', item.place || '', { maxlength: 240, name: 'place', placeholder: 'Optional' });
    const notes = h('textarea', { class: 'input', rows: 2, maxlength: 4000, name: 'notes', placeholder: 'Optional' }, item.notes || '');
    const alert = select(alerts, item.alert ?? '');
    const error = h('p', { role: 'alert', tabindex: '-1', class: 'cal-error' });
    const hint = h('p', { class: 'cal-hint' });
    const preview = h('p', { class: 'cal-preview', 'aria-live': 'polite' });
    function update() {
      start.disabled = duration.disabled = all.checked;
      until.disabled = repeat.value === 'once';
      until.min = when.value;
      const begin = +new Date(when.value + 'T' + (all.checked ? '00:00' : start.value));
      const end = all.checked && when.value ? +new Date(shifted(when.value, 1) + 'T00:00') : begin + Number(duration.value) * 60000;
      const before = alert.value !== '' &&
        (all.checked ? +new Date(when.value + 'T09:00') : begin) - Number(alert.value) * 60000 < Date.now() && repeat.value === 'once';
      const overlap = state.dates.some((d) => d.id !== item.id && d.start < end && d.end > begin);
      preview.textContent = Number.isFinite(begin) && Number.isFinite(end) && end > begin ?
        (all.checked ? 'All day' : hm(new Date(begin)) !== start.value ? 'That time is skipped by a clock change.' : 'Ends ' + clock(end) + (key(new Date(end)) !== when.value ? ' next day' : '')) +
        (overlap ? ' · Overlaps another local event' : '') : '';
      hint.textContent = (series ? 'Edits apply to the whole series. ' : '') + (alert.value === '' ? 'On this PC only. No invitations will be sent.' :
        before ? 'That reminder time has passed.' : 'Reminders work while Bob is running.' + (all.checked ? ' All-day events use 9 AM.' : ''));
    }
    const form = h('form', { class: 'cal-form', oninput: update, onsubmit: (e) => {
      e.preventDefault();
      mutate('save', { item: { id: item.id, title: title.value, day: when.value, time: all.checked ? '' : start.value, minutes: all.checked ? 1440 : Number(duration.value),
        repeat: repeat.value, until: until.disabled ? '' : until.value, alert: alert.value === '' ? null : Number(alert.value),
        place: place.value, notes: notes.value, color } }, 'Event saved.', error, revision);
    } }, field('Event name', title),
    h('div', { class: 'cal-pair' }, field(series ? 'First date' : 'Date', when), h('label', { class: 'cal-tick' }, all, 'All day')),
    h('div', { class: 'cal-pair' }, field('Start', start), field('Duration (minutes)', duration)), preview,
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
  function availability(expanded) {
    const plan = state.plan;
    if (!plan || day < today || plan.end <= Date.now()) return null;
    const gaps = plan.gaps.map(({ start, end }) => ({ start: Math.max(start, Math.ceil(Date.now() / 60000) * 60000), end })).filter((g) => g.end > g.start);
    const total = gaps.reduce((sum, gap) => sum + (gap.end - gap.start) / 60000, 0);
    const strip = h('div', { class: 'cal-strip', 'aria-hidden': 'true' });
    for (const gap of gaps) {
      const part = h('i');
      part.style.left = (gap.start - plan.start) * 100 / (plan.end - plan.start) + '%';
      part.style.width = (gap.end - gap.start) * 100 / (plan.end - plan.start) + '%';
      strip.append(part);
    }
    const add = ({ start, end }) => {
      const from = Math.max(start, Math.ceil(Date.now() / 60000) * 60000);
      if (from >= end) { refresh(); return; }
      edit({ day, time: hm(new Date(from)), minutes: Math.min(prefs.minutes, Math.floor((end - from) / 60000)) });
    };
    return h('div', { class: 'cal-availability' },
      h('div', { class: 'cal-gap-title' }, h('strong', {}, total ? lengthOf(total) + ' open' : 'Fully booked'), h('span', {}, 'Local only')),
      strip, h('div', { class: 'cal-scale' }, h('time', {}, clock(plan.start)), h('time', {}, clock(plan.end))),
      expanded && h('p', {}, 'Open times on this PC. Tasks and connected calendars aren’t included.'),
      gaps.slice(0, expanded ? gaps.length : 1).map((g) => btn([h('span', {}, clock(g.start) + ' – ' + clock(g.end)), plus()], () => add(g),
        'cal-gap', { 'aria-label': 'New event between ' + clock(g.start) + ' and ' + clock(g.end) })),
      !expanded && btn('View day', () => navigate(day, 'day', true), 'cal-link'));
  }
  function card(item) {
    const meta = [item.source, item.place, item.repeat && item.repeat !== 'once' && repeats[item.repeat],
      item.alert != null && 'Reminder'].filter(Boolean);
    const children = [h('time', {}, span(item)), h('strong', {}, item.title), item.conflict && h('small', { class: 'cal-warning' }, 'Overlaps another event'),
      meta.length > 0 && h('small', {}, meta.join(' · '))];
    const attrs = { 'data-hue': item.color, 'data-match': !!item.id && item.id === state.focusId, ...draggable(item) };
    return item.source ? h('div', { class: 'cal-card', ...attrs }, children) :
      btn(children, () => edit(item), 'cal-card', { ...attrs, title: item.repeat === 'once' ? 'Edit or drag to another day' : 'Edit series' });
  }
  function section(selected, items) {
    return h('section', { class: 'cal-day', 'data-selected': selected === day, ...target(selected) },
      h('div', { class: 'cal-day-head' }, h('div', {}, h('p', {}, selected === today ? 'Today' : label(selected, { weekday: 'long' })),
        h('h3', {}, label(selected, { month: 'long', day: 'numeric' }))),
      btn(plus(), () => edit({}, selected), 'btn', { 'aria-label': 'Add event on ' + longDay(selected) })),
      items.length ? items.map(card) : h('p', { class: 'cal-empty' }, 'No events scheduled.'),
      mode === 'month' && availability(false));
  }
  function cell(selected, items) {
    const current = selected === day, here = selected === today, n = date(selected);
    const move = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const index = (n.getDay() + 7 - (state.first ?? weekStart)) % 7;
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -index, End: 6 - index, Enter: 0 }[e.key];
      if (by === undefined) return;
      e.preventDefault();
      navigate(shifted(selected, by), e.key === 'Enter' ? 'day' : mode, true);
    };
    const hit = btn(h('span', {}, n.getDate()), () => navigate(selected, mode, true), 'cal-number', {
      tabindex: current ? '0' : '-1', 'data-date': selected, 'aria-current': here ? 'date' : undefined, 'aria-pressed': String(current),
      'aria-label': longDay(selected) + ', ' + items.length + (items.length === 1 ? ' event' : ' events'), onkeydown: move,
    });
    const cls = ['cal-cell', here && 'cal-today', current && 'cal-selected', selected.slice(0, 7) !== day.slice(0, 7) && mode === 'month' && 'cal-out',
      [0, 6].includes(n.getDay()) && 'cal-weekend'].filter(Boolean).join(' ');
    const limit = mode === 'week' ? 4 : prefs.density === 'compact' ? 1 : 2;
    return h('div', { class: cls, role: 'gridcell', 'aria-selected': String(current), ...target(selected) }, hit, items.slice(0, limit).map((e) => {
      const title = span(e) + ' · ' + e.title;
      return btn([e.time && h('time', {}, clock(e.start) + ' '), e.title], () => e.source ? navigate(selected, 'day') : edit(e), 'cal-chip', {
        title, 'aria-label': title, 'data-hue': e.color, ...draggable(e),
      });
    }), items.length > limit && btn('+' + (items.length - limit) + ' more', () => navigate(selected, 'day'), 'cal-more'));
  }
  function render() {
    if (closed || !state) return;
    el.dataset.hue = state.color;
    el.dataset.density = prefs.density;
    jump.value = day;
    for (const b of modes.children) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    const from = key(new Date(state.from));
    const days = Array.from({ length: state.count }, (_, n) => shifted(from, n));
    const agenda = mode === 'agenda', weekly = mode === 'week', daily = mode === 'day', query = search.value.trim().toLocaleLowerCase();
    const items = new Map(state.items.map((item) => [item.id, item]));
    const rows = [...state.dates.map((row) => ({ ...items.get(row.id), ...row })), ...remote].sort((a, b) => a.start - b.start);
    const byDay = new Map(days.map((d) => [d, []]));
    for (const e of rows) {
      const original = key(new Date(e.start));
      if (e.start < state.from && (!e.end || e.end <= state.from)) continue;
      let d = original < from ? from : original;
      while (byDay.has(d)) {
        byDay.get(d).push(d === original ? e : { ...e, continued: true });
        d = shifted(d, 1);
        if (!e.end || +new Date(d + 'T00:00') >= e.end) break;
      }
    }
    month.textContent = query ? 'Search results' : daily ? longDay(day) : !agenda && !weekly ? label(day, { month: 'long', year: 'numeric' }) :
      shortDay(from) + ' – ' + shortDay(days.at(-1)) + ', ' + date(days.at(-1)).getFullYear();
    board.className = 'cal-board cal-' + (query ? 'results' : daily ? 'single' : mode);
    if (query) {
      const matches = state.items.filter((item) => [item.title, item.place, item.notes].join(' ').toLocaleLowerCase().includes(query));
      matches.sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
      board.replaceChildren(...(matches.length ? matches.map((item) => h('section', { class: 'cal-result' },
        btn(longDay(item.day), () => navigate(item.day, 'month'), 'btn quiet'), card({ ...item, start: +new Date(item.day + 'T' + (item.time || '00:00')) }))) :
        [h('p', { class: 'cal-empty' }, 'No local events match your search.')]));
      return;
    }
    board.replaceChildren();
    if (daily) {
      const list = section(day, byDay.get(day));
      const aside = h('aside', { class: 'cal-time' }, h('h3', {}, 'Find time'), availability(true) ||
        h('p', {}, 'Your preferred hours have passed for this date.'),
      h('div', { class: 'cal-tip' }, h('strong', {}, 'Try saying'), h('p', {}, '“When am I free tomorrow on my local calendar?”')));
      board.append(list, aside);
      return;
    }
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
      prefs = data.prefs || defaults;
      render();
      preferences();
      tick();
      if (focus) (board.querySelector('[aria-pressed=true]') || month).focus();
      if (data.draft !== undefined) edit({ title: data.draft });
      if (data.editId || data.cancelId) {
        const item = state.items.find((i) => i.id === (data.editId || data.cancelId));
        if (item && !popup && data.cancelId) confirm('Delete this local event?', item.title + ' · ' + longDay(item.day), 'Delete event',
          () => mutate('remove', { id: item.id }, 'Event deleted.', null, data.revision));
        else if (item) edit(item);
      }
      if (!tasks && !linked) return;
      const extras = await ask('sources', { day, mode, first: data.first ?? weekStart, linked, tasks });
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
    document.removeEventListener('keydown', keys);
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
  document.addEventListener('keydown', keys);
  month.tabIndex = -1;
  el.append(head, h('div', { class: 'cal-tools' }, quick, settings), controls, note, board,
    h('p', { class: 'cal-foot' }, 'On this PC · Select an event to edit it. Drag a one-time event to a different day to move it.'));
  tick();
  timer = setInterval(tick, 15000);
  await refresh();
  return leave;
}
