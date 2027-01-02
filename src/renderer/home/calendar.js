// The private calendar lives entirely inside Home. Dates are local wall days,
// including the week when the clocks change. A visit owns all pending reads.
import { ICONS } from '../icons.js';
import { hours } from './calendar-hours.js';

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
const plainDay = (day) => label(day, { weekday: 'long', month: 'long', day: 'numeric' });
const shortDay = (day) => label(day, { month: 'short', day: 'numeric' });
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const colors = ['blue', 'teal', 'green', 'gold', 'orange', 'rose', 'purple'];
const repeats = { once: 'Doesn’t repeat', daily: 'Daily', weekdays: 'Weekdays', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };
// A series may skip weeks: "weekly:2" in the choices is every other week.
const UNIT = { daily: 'days', weekly: 'weeks', monthly: 'months', yearly: 'years' };
const rhythm = (item) => (item.every > 1 ? item.repeat + ':' + item.every : item.repeat || 'once');
const rhythmName = (value) => { const [kind, n] = value.split(':'); return !n ? repeats[kind] : value === 'weekly:2' ? 'Every other week' : 'Every ' + n + ' ' + UNIT[kind]; };
const alerts = [['', 'No reminder'], [0, 'At the start'], [5, '5 minutes before'], [10, '10 minutes before'], [15, '15 minutes before'],
  [30, '30 minutes before'], [60, '1 hour before'], [1440, '1 day before']];
const views = ['month', 'week', 'day', 'agenda'];
const defaults = { first: -1, mode: 'month', clock: 'auto', density: 'roomy', start: 9, end: 17, minutes: 60, linked: true, tasks: false };
const hm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
const lengthOf = (minutes) => [minutes >= 60 && Math.floor(minutes / 60) + 'h', minutes % 60 && (minutes % 60) + 'm'].filter(Boolean).join(' ') || '0m';
const LENGTHS = [15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 240, 300, 360, 480, 600, 720, 1440];
const inWords = (n) => n < 60 ? n + ' minutes' : n === 60 ? '1 hour' : n % 60 ? lengthOf(n).replace('h', ' h').replace('m', ' min') : n / 60 + ' hours';

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, field, input, area } = ui, visit = await call('enter');
  const ask = (what, data) => call(what, { id: visit, data });
  const btn = (text, fn, cls = '', attrs = {}) => h('button', { type: 'button', class: cls, onclick: fn, ...attrs }, text);
  const plus = () => icon('M12 6v12M6 12h12');
  const weekStart = first();
  let prefs = defaults;
  const clock = (when) => new Date(when).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit',
    ...(prefs.clock !== 'auto' && { hourCycle: prefs.clock === '24' ? 'h23' : 'h12' }) });
  const hourName = (n) => new Date(2020, 4, 10, n).toLocaleTimeString([], prefs.clock === '24' ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } :
    { hour: 'numeric', ...(prefs.clock === '12' && { hourCycle: 'h12' }) });
  /** From when to when, in as few words as will do: "8:00 – 9:30 AM". */
  const between = (a, b) => key(new Date(a)) === key(new Date(b)) ? new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit',
    ...(prefs.clock !== 'auto' && { hourCycle: prefs.clock === '24' ? 'h23' : 'h12' }) }).formatRange(a, b) : clock(a) + ' – ' + clock(b);
  const span = (e) => {
    const end = e.end || e.minutes && e.start + e.minutes * 60000;
    if (!e.time) return 'All day';
    if (e.continued) return 'Continues' + (end ? ' until ' + clock(end) : '');
    return end ? between(e.start, end) + (key(new Date(end)) !== key(new Date(e.start)) ? ' (+1 day)' : '') : clock(e.start);
  };
  let state, day, mode, remote = [], known = [], drag, today = key(new Date());
  let closed = false, popup, confirmation, request = 0, busy = false, timer, grid, scrolled = null;
  el.classList.add('calendar-page');
  const note = h('p', { class: 'cal-note', role: 'status', hidden: true });
  function say(message) {
    if (closed) return;
    note.textContent = message || '';
    note.hidden = !message;
  }
  /** Something was done: said at the lower edge, where it can be taken back. */
  const done = (message, back) => !closed && ui.toast(message, back && ['Undo', () => !closed && back()]);
  const search = input({ type: 'search', autocomplete: 'off', placeholder: 'Find an event', 'aria-label': 'Find an event', oninput: () => render() });
  const jump = input({ type: 'date', 'aria-label': 'Go to a date', min: '1001-01-01', max: '9998-12-31',
    onchange: () => { if (jump.value && jump.checkValidity()) navigate(jump.value); } });
  const month = h('h2', { 'aria-live': 'polite' });
  const board = h('div', { class: 'cal-board' });
  const current = h('time', { class: 'cal-now' });
  const beside = h('div', { class: 'cal-beside', role: 'group', 'aria-label': 'Shown in the calendar', hidden: true });
  const modes = ui.seg('Calendar view', views.map((m) => [m, cap(m)]), 'month', (m) => navigate(day, m));
  modes.classList.add('cal-modes');
  [...modes.children].forEach((b, i) => Object.assign(b, { type: 'button', title: cap(views[i]) + ' view (' + views[i][0].toUpperCase() + ')' }).setAttribute('aria-keyshortcuts', views[i][0]));
  [...modes.children].forEach((b, i) => (b.dataset.mode = views[i]));
  const head = ui.head('Calendar', current, btn([plus(), 'New event'], () => edit(), 'btn flow cal-new', { 'aria-keyshortcuts': 'n', title: 'New event (N)' }));
  const controls = h('div', { class: 'cal-controls' }, h('div', { class: 'cal-arrows' },
    btn(icon('M15 5l-7 7 7 7'), () => step(-1), 'btn', { 'aria-label': 'Previous period', title: 'Earlier (Page Up)' }),
    btn('Today', () => navigate(today), 'btn', { title: 'Go to today (T)' }),
    btn(icon('M9 5l7 7-7 7'), () => step(1), 'btn', { 'aria-label': 'Next period', title: 'Later (Page Down)' })),
  month, modes);
  const quick = h('div', { class: 'cal-toolbar' }, search, jump,
    btn(icon(...ICONS.keyboard || ['M3 6h18v12H3z', 'M7 10h.01M11 10h.01M15 10h.01M8 14h8']), shortcuts, 'icon-btn cal-keys', { 'aria-label': 'Calendar shortcuts', title: 'Calendar shortcuts (?)' }),
    btn('Customize', () => customize(), 'btn quiet cal-customize'));
  function tick() {
    const now = new Date(), actual = key(now);
    if (today !== actual) {
      const follow = day === today && !popup && !search.value;
      today = actual;
      if (follow) navigate(actual);
      else render();
    }
    current.textContent = label(today, { weekday: 'long', month: 'long', day: 'numeric' }) + ', ' + clock(now);
    grid?.now();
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
      ['/', 'Find an event'], ['← ↑ ↓ →', 'Go from day to day, or from hour to hour'], ['Shift + ← ↑ ↓ →', 'Move the event that is selected'], ['Ctrl + ↑ ↓', 'Make it shorter or longer'], ['Home / End', 'First or last day of the week'],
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
    if (e.target.closest('input, select, textarea, [contenteditable]')) return;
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
  function customize() {
    if (popup || closed || !state) return;
    let color = state.color;
    const picks = {}, revision = state.revision;
    const pick = (id, name, values) => {
      picks[id] = ui.select(name, values, prefs[id], null, { name: id });
      return field(name, picks[id]);
    };
    const times = Array.from({ length: 25 }, (_, n) => [n, clock(new Date(2020, 4, 10, n)) + (n === 24 ? ' (+1)' : '')]);
    const until = pick('end', 'Until', times.slice(1));
    const form = h('form', { class: 'cal-prefs', onsubmit: async (e) => {
      e.preventDefault();
      const next = { ...prefs, ...Object.fromEntries(Object.entries(picks).map(([k, node]) => [k, typeof defaults[k] === 'number' ? Number(node.value) : node.value])) };
      if (next.end <= next.start) return void until.wrong('Choose a time later than the start.');
      const same = Object.keys(next).every((k) => next[k] === prefs[k]), hue = color !== state.color;
      if (!same) await mutate('preferences', { prefs: next }, hue ? '' : 'Saved', { revision });
      if (hue) await mutate('color', { color }, 'Saved', { revision: revision + !same });
      if (same && !hue) popup?.();
    } }, ui.fields(
      pick('mode', 'Open Calendar in', views.map((v) => [v, cap(v)])),
      pick('first', 'Week starts on', [[-1, 'As in Windows'], [1, 'Monday'], [0, 'Sunday']]),
      pick('clock', 'Time format', [['auto', 'As in Windows'], ['12', '12-hour'], ['24', '24-hour']]),
      pick('density', 'Spacing', [['roomy', 'Comfortable'], ['compact', 'Compact']]),
      pick('start', 'Find time from', times.slice(0, -1)), until,
      pick('minutes', 'New events take', [15, 30, 45, 60, 90, 120].map((n) => [n, inWords(n)])),
      field('Color of new events', swatches('Color of new events', color, (c) => { color = c; }))),
    h('div', { class: 'cal-kept' }, ui.note('Your events are kept on this PC, locked with your Windows account. Nobody is invited or told.', 'safe'),
      !state.linked && ui.note('Google, Outlook or another calendar can be shown here as well.', 'tip', ui.link('Connect one', () => { popup?.(); go('connections'); }))));
    popup = ui.dialog({ title: 'Customize the calendar', wide: true, body: form, first: picks.mode, immediate: true, acts: (close) => ui.acts({
      away: btn('Delete all events', () => confirm('Delete all events?', 'Every event and reminder that is kept here is deleted, and the calendar looks as it did at first.', 'Delete all events',
        () => mutate('clear', {}, 'All events are deleted', { revision })), 'btn danger', { disabled: !state.items.length && state.color === 'blue' && Object.keys(defaults).every((k) => prefs[k] === defaults[k]) }),
      quiet: btn('Cancel', () => close(), 'btn quiet'), main: btn('Save', () => form.requestSubmit(), 'btn main'),
    }), onclose: () => { popup = null; } });
  }
  /** What else is shown among the events, each with the color it has. Pressing one takes it out or brings it back. */
  function sources() {
    const choice = (id, name) => btn([icon('M5 12.500l4.500 4.500L19 7.500'), name], () => mutate('preferences', { prefs: { ...prefs, [id]: !prefs[id] } }), 'cal-choice', { 'aria-pressed': String(prefs[id]) });
    const all = [state.linked && choice('linked', 'Connected calendars'), state.tasks && choice('tasks', 'Tasks')].filter(Boolean);
    const names = prefs.linked && state.linked ? known.filter((c) => c.name !== 'Connected calendar').map((c) => { const x = h('span', { class: 'cal-name', 'data-hue': c.color }, h('i', { class: 'cal-dot' }), c.name); if (c.tint) x.style.setProperty('--tone', c.tint); return x; }) : [];
    if (all.length) all.splice(state.linked ? 1 : 0, 0, ...names);
    const focus = beside.contains(document.activeElement) && [...beside.children].indexOf(document.activeElement);
    beside.replaceChildren(...all);
    beside.hidden = !all.length;
    if (focus !== false) beside.children[Math.min(focus, all.length - 1)]?.focus?.();
  }
  function confirm(title, text, action, yes) {
    if (confirmation) return;
    confirmation = ui.dialog({ title, text, immediate: true, acts: (close) => ui.acts({
      quiet: btn('Keep it', () => close(), 'btn quiet'), main: btn(action, () => { close(); yes(); }, 'btn danger'),
    }), onclose: () => { confirmation = null; } });
  }
  /** @param undo (what it was before) => how to take it back  @param error where a fault is said, in a form that stays open
   *  @param stay leave the day that is open  @returns whether it was done */
  async function mutate(what, data, message, { error, revision = state.revision, undo, stay = false } = {}) {
    if (busy || closed) return false;
    busy = true;
    const before = state;
    let ok = false;
    try {
      await ask(what, { revision, ...data });
      if (closed) return true;
      ok = true;
      popup?.();
      search.value = '';
      if (data.item && !stay) day = data.item.day;
      if (what === 'clear') mode = 'month';
      say('');
      await refresh();
      if (message) done(message, undo?.(before));
    } catch (e) {
      if (closed) return false;
      if (error?.isConnected) { error.textContent = e.message; error.focus(); }
      else say(e.message);
      if (!ok) render(); // what was moved goes back to where it is kept
    } finally { busy = false; }
    return ok;
  }
  const kept = (id, from = state) => from.items.find((i) => i.id === id);
  /** Puts an event somewhere else, and back again at a word. */
  function shift(row, to, words) {
    const was = kept(row.id);
    if (!was || busy) return busy ? render() : refresh();
    return mutate('save', { item: { ...was, ...to } }, words, { stay: true,
      undo: () => () => mutate('save', { item: was }, 'It is back where it was', { stay: true }) });
  }
  function remove(id, series, options = {}) {
    return mutate('remove', { id }, series ? 'The whole series is deleted' : 'The event is deleted', { ...options,
      undo: (before) => { const { id: gone, ...was } = kept(id, before); return () => mutate('save', { item: was }, 'It is back', { stay: true }); } });
  }
  function edit(item = {}, selected = day) {
    if (closed || popup || busy) return;
    const revision = state.revision, series = item.repeat && item.repeat !== 'once', length = item.time ? item.minutes : item.minutes || prefs.minutes;
    let color = item.color || state.color;
    const title = input({ value: item.title || '', required: true, maxlength: 180, name: 'title', autocomplete: 'off', placeholder: 'Lunch with Ana' });
    const when = input({ type: 'date', value: item.day || selected, required: true, min: '1001-01-01', max: '9998-12-31', name: 'day' });
    const now = new Date(), hour = selected === today ? Math.min(Math.max(prefs.start, now.getHours() + 1), 23) : prefs.start;
    const start = input({ type: 'time', value: item.time || pad(hour) + ':00', required: true, name: 'time' });
    const duration = ui.select('Takes', [...new Set([...LENGTHS, length])].sort((a, b) => a - b).map((n) => [n, inWords(n)]), length, null, { name: 'minutes' });
    const all = h('input', { type: 'checkbox', checked: item.time === '', name: 'all', onchange: update });
    const rhythms = ['once', 'daily', 'weekdays', 'weekly', 'weekly:2', 'monthly', 'yearly'];
    if (!rhythms.includes(rhythm(item))) rhythms.splice(5, 0, rhythm(item));
    const repeat = ui.select('Repeats', rhythms.map((value) => [value, rhythmName(value)]), rhythm(item), null, { name: 'repeat' });
    const left = (item.but || []).filter((day) => day >= today), skips = h('input', { type: 'checkbox', checked: true, name: 'but' });
    const until = input({ type: 'date', value: item.until || '', min: when.value, max: '9998-12-31', name: 'until' });
    const where = input({ value: item.place || '', maxlength: 240, name: 'place', autocomplete: 'off' });
    const notes = area({ value: item.notes || '', rows: 2, maxlength: 4000, name: 'notes' });
    const alert = ui.select('Remind me', alerts, item.alert ?? '', null, { name: 'alert' });
    const error = h('p', { role: 'alert', tabindex: '-1', class: 'cal-error' });
    const hint = h('p', { class: 'cal-hint' });
    const preview = h('p', { class: 'cal-preview', 'aria-live': 'polite' });
    const last = field('Until (if you like)', until), begins = field('Starts', start), takes = field('Takes', duration);
    function update() {
      begins.hidden = takes.hidden = all.checked;
      start.disabled = duration.disabled = all.checked;
      last.hidden = until.disabled = repeat.value === 'once';
      until.min = when.value;
      const begin = +new Date(when.value + 'T' + (all.checked ? '00:00' : start.value));
      const end = all.checked && when.value ? +new Date(shifted(when.value, 1) + 'T00:00') : begin + Number(duration.value) * 60000;
      const before = alert.value !== '' &&
        (all.checked ? +new Date(when.value + 'T09:00') : begin) - Number(alert.value) * 60000 < Date.now() && repeat.value === 'once';
      const overlap = [...state.dates, ...remote.filter((d) => d.time && d.end)].some((d) => (!item.id || d.id !== item.id) && d.start < end && d.end > begin);
      preview.textContent = Number.isFinite(begin) && Number.isFinite(end) && end > begin ?
        (all.checked ? 'The whole day' : hm(new Date(begin)) !== start.value ? 'The clocks change then, so that time does not exist.' : 'Until ' + clock(end) + (key(new Date(end)) !== when.value ? ' on the next day' : '')) +
        (overlap ? '. Overlaps another event' : '') : '';
      hint.textContent = [series && 'This changes the whole series.', alert.value !== '' && (before ? 'That reminder time has passed.' :
        'I remind you while I’m running.' + (all.checked ? ' For a whole day, that counts from 9 in the morning.' : ''))].filter(Boolean).join(' ');
      hint.hidden = !hint.textContent;
    }
    const form = h('form', { class: 'cal-form', oninput: update, onsubmit: (e) => {
      e.preventDefault();
      const data = { id: item.id, title: title.value, day: when.value, time: all.checked ? '' : start.value, minutes: all.checked ? 1440 : Number(duration.value),
        repeat: repeat.value.split(':')[0], every: Number(repeat.value.split(':')[1]) || 1,
        but: skips.checked && repeat.value === rhythm(item) ? item.but || [] : [], until: until.disabled ? '' : until.value, alert: alert.value === '' ? null : Number(alert.value),
        place: where.value, notes: notes.value, color };
      mutate('save', { item: data }, item.id ? 'Saved' : 'Added for ' + plainDay(data.day), { error, revision, undo: (before) => {
        const was = item.id && kept(item.id, before), made = !item.id && state.items.find((i) => !kept(i.id, before));
        return was ? () => mutate('save', { item: was }, 'It is as it was', { stay: true }) : made && (() => mutate('remove', { id: made.id }, 'It is taken out again'));
      } });
    } }, ui.fields(Object.assign(field('What', title), { className: 'labelled k-whole' }),
      field(series ? 'First day' : 'Day', when), h('label', { class: 'cal-tick' }, all, 'The whole day'), begins, takes, Object.assign(preview, { className: 'cal-preview k-whole' }),
      field('Repeats', repeat), last,
      ...(left.length ? [h('label', { class: 'cal-tick k-whole' }, skips, 'Leave out ' + left.slice(0, 3).map((day) => new Date(day + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })).join(', ') + (left.length > 3 ? ' and ' + (left.length - 3) + ' more' : ''))] : []), field('Remind me', alert), Object.assign(field('Where (if you like)', where), { className: 'labelled k-whole' }),
      Object.assign(field('Notes (if you like)', notes), { className: 'labelled k-whole' }), Object.assign(field('Color', swatches('Color', color, (v) => { color = v; })), { className: 'labelled k-whole' })), hint, error);
    update();
    popup = ui.dialog({ title: item.id ? series ? 'Edit series' : 'Edit event' : 'New event', first: title, body: form, immediate: true, wide: true,
      acts: (close) => ui.acts({
        away: item.id && btn('Delete', () => confirm(series ? 'Delete the whole series?' : 'Delete this event?',
          series ? 'Every date of it and its reminders go.' : 'Its reminder goes as well.',
          series ? 'Delete series' : 'Delete event', () => remove(item.id, series, { error, revision })), 'btn danger'),
        quiet: btn('Cancel', () => close(), 'btn quiet'), main: btn(series ? 'Save series' : 'Save event', () => form.requestSubmit(), 'btn main'),
      }), onclose: () => { popup = null; } });
  }
  /** One from somewhere else is only looked at. */
  function look(item) {
    if (closed || popup) return;
    popup = ui.dialog({ title: item.title, text: longDay(key(new Date(item.start))) + ', ' + span(item), immediate: true,
      body: ui.note(item.connected ? 'It comes from “' + item.source + '”. That is where it can be changed.' : 'This is one of your tasks. You find it under Tasks.', 'tip'),
      acts: (close) => ui.acts({ main: btn('Done', () => close(), 'btn main') }), onclose: () => { popup = null; } });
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
        const item = drag;
        drag = null;
        if (item && item.day !== selected) shift(item, { day: selected }, 'Moved to ' + plainDay(selected));
      },
    };
  }
  /** The time between events, those of the connected calendars included when they are shown. */
  function availability(expanded) {
    const plan = state.plan;
    if (!plan || day < today || plan.end <= Date.now()) return null;
    let gaps = plan.gaps.map(({ start, end }) => ({ start: Math.max(start, Math.ceil(Date.now() / 60000) * 60000), end }));
    for (const e of remote.filter((r) => r.connected && r.time && r.end)) gaps = gaps.flatMap((g) => e.end <= g.start || e.start >= g.end ? [g] : [{ start: g.start, end: e.start }, { start: e.end, end: g.end }]);
    gaps = gaps.filter((g) => g.end - g.start >= 60000);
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
      h('div', { class: 'cal-gap-title' }, h('strong', {}, total ? lengthOf(total) + ' free' : 'No time left')),
      strip, h('div', { class: 'cal-scale' }, h('time', {}, clock(plan.start)), h('time', {}, clock(plan.end))),
      expanded && state.linked && !prefs.linked && h('p', {}, 'The connected calendars are not counted here.'),
      gaps.slice(0, expanded ? gaps.length : 1).map((g) => btn([h('span', {}, between(g.start, g.end)), plus()], () => add(g),
        'cal-gap', { 'aria-label': 'New event between ' + clock(g.start) + ' and ' + clock(g.end) })),
      !expanded && btn('See the day', () => navigate(day, 'day', true), 'inline-link cal-link'));
  }
  const toned = (node, item) => { if (item.tint) node.style.setProperty('--tone', item.tint); return node; };
  function card(item) {
    const meta = [item.source, item.place, item.repeat && item.repeat !== 'once' && rhythmName(rhythm(item)),
      item.alert != null && 'Reminder'].filter(Boolean);
    const children = [h('time', {}, span(item)), h('strong', {}, item.title), item.conflict && h('small', { class: 'cal-warning' }, 'Overlaps another event'),
      meta.length > 0 && h('small', {}, meta.join(' · '))];
    const attrs = { 'data-id': item.id, 'data-hue': item.color, 'data-match': !!item.id && item.id === state.focusId, ...draggable(item) };
    return toned(btn(children, () => item.source ? look(item) : edit(item), 'cal-card', { ...attrs, title: item.source ? item.source : item.repeat === 'once' ? 'Open it, or drag it to another day' : 'Open the series' }), item);
  }
  function chip(item, selected) {
    const title = span(item) + ' · ' + item.title;
    return toned(btn([item.time && !item.continued && h('time', {}, clock(item.start) + ' '), h('span', {}, item.title)], () => item.source ? look(item) : edit(item), 'cal-chip', {
      title, 'data-id': item.id, 'aria-label': title, 'data-hue': item.color, 'data-day': selected, ...draggable(item),
    }), item);
  }
  function section(selected, items) {
    return h('section', { class: 'cal-day', 'data-selected': selected === day, ...target(selected) },
      h('div', { class: 'cal-day-head' }, h('div', {}, h('h3', {}, label(selected, { month: 'long', day: 'numeric' })),
        h('p', {}, selected === today ? 'Today' : label(selected, { weekday: 'long' }))),
      btn(plus(), () => edit({}, selected), 'icon-btn', { 'aria-label': 'Add event on ' + longDay(selected), title: 'New event on this day' })),
      items.length ? items.map(card) : h('p', { class: 'cal-empty' }, 'Nothing planned.'),
      mode === 'month' && availability(false));
  }
  /** A date to be pressed. The arrow keys go from one to the next, Enter opens the day. */
  function number(selected, count, children) {
    const current = selected === day, here = selected === today, n = date(selected);
    const move = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const index = (n.getDay() + 7 - (state.first ?? weekStart)) % 7;
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -index, End: 6 - index, Enter: 0 }[e.key];
      if (by === undefined) return;
      e.preventDefault();
      if (e.key === 'ArrowDown' && grid) return grid.focus(selected, grid.hour()); // from the names of the days into their hours
      navigate(shifted(selected, by), e.key === 'Enter' ? 'day' : mode, true);
    };
    return btn(children, () => navigate(selected, mode, true), 'cal-number', {
      tabindex: current ? '0' : '-1', 'data-date': selected, 'aria-current': here ? 'date' : undefined, 'aria-pressed': String(current),
      'aria-label': longDay(selected) + ', ' + count + (count === 1 ? ' event' : ' events'), onkeydown: move,
    });
  }
  const marks = (selected) => [selected === today && 'cal-today', selected === day && 'cal-selected', [0, 6].includes(date(selected).getDay()) && 'cal-weekend'];
  function cell(selected, items) {
    const hit = number(selected, items.length, h('span', {}, date(selected).getDate()));
    const cls = ['cal-cell', ...marks(selected), selected.slice(0, 7) !== day.slice(0, 7) && 'cal-out'].filter(Boolean).join(' ');
    const limit = prefs.density === 'compact' ? 2 : 3;
    // Three of three are shown, but of four only two: the line that says how many are left takes the place of one.
    const shown = items.length > limit ? limit - 1 : limit;
    return h('div', { class: cls, role: 'gridcell', 'aria-selected': String(selected === day), ...target(selected) }, hit, items.slice(0, shown).map((e) => chip(e, selected)),
      items.length > shown && btn('+' + (items.length - shown) + ' more', () => navigate(selected, 'day'), 'cal-more'));
  }
  /** The hours of the days that are shown, with everything in its place. */
  function schedule(days, byDay) {
    const single = days.length === 1, rows = (d) => byDay.get(d).map((r) => ({ ...r, focused: !!r.id && r.id === state.focusId }));
    grid = hours({
      ui, days, rows, today, selected: day, prefs, full: single, chip,
      heads: (d) => h('div', { class: ['cal-col-head', ...marks(d)].filter(Boolean).join(' ') }, number(d, byDay.get(d).length, [h('small', {}, label(d, { weekday: single ? 'long' : 'short' })), h('span', {}, date(d).getDate())])),
      words: { clock, span, between, long: plainDay, hour: hourName },
      on: {
        open: (row) => row.source ? look(row) : edit(row),
        add: (item) => edit(item, item.day),
        move: async (row, to, focus) => {
          const same = to.day === key(new Date(row.start)) && to.time === row.time;
          await shift(row, to, same ? 'It takes ' + inWords(to.minutes) + ' now' : 'Moved to ' + (to.day === row.day ? '' : plainDay(to.day) + ', ') + clock(+new Date(to.day + 'T' + to.time)));
          if (focus) board.querySelector('[data-id="' + CSS.escape(row.id) + '"]')?.focus();
        },
        refuse: () => say('This one repeats. Open it to change the whole series.'),
        edge: (n, hour) => navigate(shifted(day, single ? n : 7 * n), mode, { hour, side: n }),
      },
    });
    return grid.el;
  }
  function render() {
    if (closed || !state) return;
    el.dataset.hue = state.color;
    if (grid) scrolled = grid.el.isConnected && grid.el.dataset.shown === mode + state.from ? grid.el.scrollTop : null, grid.leave(), (grid = null);
    el.dataset.density = prefs.density;
    jump.value = day;
    for (const b of modes.children) b.setAttribute('aria-checked', String(b.dataset.mode === mode)), (b.tabIndex = b.dataset.mode === mode ? 0 : -1);
    sources();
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
      new Intl.DateTimeFormat([], { month: 'short', day: 'numeric', year: 'numeric' }).formatRange(date(from), date(days.at(-1)));
    board.className = 'cal-board cal-' + (query ? 'results' : daily ? 'single' : mode);
    if (query) {
      const all = [...state.items.map((item) => ({ ...item, start: +new Date(item.day + 'T' + (item.time || '00:00')) })), ...remote.map((item) => ({ ...item, day: key(new Date(item.start)) }))];
      const matches = all.filter((item) => [item.title, item.place, item.notes].join(' ').toLocaleLowerCase().includes(query)).sort((a, b) => a.start - b.start);
      board.replaceChildren(...(matches.length ? matches.map((item) => h('section', { class: 'cal-result' },
        btn(longDay(item.day), () => navigate(item.day, 'day'), 'btn quiet'), card(item))) :
        [ui.empty('Nothing found', 'No event has “' + search.value.trim().slice(0, 60) + '” in its name, place or notes.')]));
      return;
    }
    board.replaceChildren();
    if (daily || weekly) {
      board.append(schedule(days, byDay));
      grid.el.dataset.shown = mode + state.from;
      if (daily) board.append(h('aside', { class: 'cal-time' }, h('h3', {}, 'Find time'), availability(true) ||
        h('p', {}, 'The hours you chose are over on this day.'),
      h('div', { class: 'cal-tip' }, h('strong', {}, 'Try saying'), h('p', {}, state.linked ? '“When am I free tomorrow on my local calendar?”' : '“When am I free tomorrow?”'))));
      grid.scroll(scrolled ?? undefined);
      return;
    }
    if (!agenda) {
      const row = (children) => h('div', { role: 'row', class: 'cal-row' }, children);
      const table = h('div', { class: 'cal-grid', role: 'grid', 'aria-label': 'Days. Use the arrow keys to move between dates.' },
        row(days.slice(0, 7).map((d) => h('span', { class: 'cal-dow', role: 'columnheader' }, label(d, { weekday: 'short' })))));
      for (let i = 0; i < days.length; i += 7) table.append(row(days.slice(i, i + 7).map((d) => cell(d, byDay.get(d)))));
      const selected = section(day, byDay.get(day));
      const soon = days.filter((d) => d > day && byDay.get(d).length).slice(0, 3);
      if (soon.length) selected.append(h('div', { class: 'cal-next' }, h('p', {}, 'Coming up'),
        soon.map((d) => btn([h('time', {}, shortDay(d)), h('span', {}, byDay.get(d)[0].title)], () => navigate(d)))));
      else if (!byDay.get(day).length) selected.append(h('div', { class: 'cal-tip' }, h('strong', {}, 'Try saying'),
        h('p', {}, '“Add lunch with a friend tomorrow at noon.”')));
      board.append(table, selected);
      return;
    }
    const show = days.filter((d) => byDay.get(d).length);
    board.append(...(show.length ? show.map((d) => section(d, byDay.get(d))) :
      [ui.empty('Nothing in the next 30 days', 'Press “New event”, or say “Add dentist on Friday at 9”.', { mark: icon(...ICONS.calendar) })]));
  }
  /** Where the keyboard is on the board, so that it is there again when the board is drawn anew. */
  function keep() {
    const at = board.contains(document.activeElement) && document.activeElement, name = at && ['date', 'id', 'slot'].find((k) => at.dataset[k]);
    return () => name && board.querySelector('[data-' + name + '="' + CSS.escape(at.dataset[name]) + '"]')?.focus({ preventScroll: true });
  }
  function navigate(selected, view = mode, focus = false) {
    if (selected < '1001-01-01' || selected > '9998-12-31') return;
    search.value = '';
    say('');
    day = selected;
    mode = view;
    refresh(focus);
  }
  /** @param focus true for the day that is chosen, or { hour, side } for an hour in the week beside this one */
  async function refresh(focus = false) {
    const mine = ++request;
    try {
      const data = await ask('view', { day, mode, first: weekStart });
      if (closed || request !== mine) return;
      const same = state?.from === data.from && state.count === data.count, back = keep();
      state = data;
      day = data.day;
      mode = data.mode;
      prefs = { ...defaults, ...data.prefs };
      // What is shown beside stays until it has been read again, so that nothing blinks.
      if (!same || !(data.linked && prefs.linked)) remote = remote.filter((r) => same && !r.connected);
      if (!prefs.tasks) remote = remote.filter((r) => r.connected);
      render();
      tick();
      if (focus?.side) grid?.focus(key(new Date(focus.side > 0 ? state.from : +date(shifted(key(new Date(state.from)), state.count - 1)))), focus.hour);
      else if (focus) (board.querySelector('.cal-number[aria-pressed=true]') || month).focus();
      else back();
      if (data.draft !== undefined) edit({ title: data.draft });
      if (data.editId || data.cancelId) {
        const item = state.items.find((i) => i.id === (data.editId || data.cancelId));
        if (item && !popup && data.cancelId) confirm('Delete this event?', item.title + ' · ' + longDay(item.day), 'Delete event',
          () => remove(item.id, false, { revision: data.revision }));
        else if (item) edit(item);
      }
      also(mine);
    } catch (e) { if (request === mine) say(e.message); }
  }
  /** What comes from elsewhere takes longer, and nobody waits for it. */
  async function also(mine) {
    const linked = !!state.linked && prefs.linked, tasks = !!state.tasks && prefs.tasks;
    if (!linked && !tasks) return;
    try {
      const extras = await ask('sources', { day, mode, first: state.first ?? weekStart, linked, tasks });
      while (!closed && request === mine && grid?.busy()) await new Promise((r) => setTimeout(r, 200)); // never under their fingers
      if (closed || request !== mine) return;
      remote = extras.dates;
      known = extras.calendars || [];
      if (extras.partial) say('I couldn’t read all of your connected calendars just now. What you see of them may be missing something.');
      const back = keep();
      render();
      back();
    } catch (e) { if (!closed && request === mine) say(e.message); }
  }
  function leave() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', keys);
    clearInterval(timer);
    confirmation?.();
    popup?.();
    grid?.leave();
    state = drag = null;
    remote = [];
    el.replaceChildren();
    call('leave', visit).catch(() => {});
  }
  on((data) => {
    if (closed) return;
    if (data.expired) {
      leave();
      el.append(ui.empty('Another key is in use now', 'Every key has a calendar of its own. Open the page again to see the one that goes with it.'));
    } else if (data.refresh) {
      search.value = '';
      refresh();
    } else if (data.reminder) say('A reminder for ' + plainDay(data.reminder) + '.');
  });
  document.addEventListener('keydown', keys);
  month.tabIndex = -1;
  el.append(head, controls, h('div', { class: 'cal-tools' }, beside, quick), note, board);
  tick();
  timer = setInterval(tick, 15000);
  await refresh();
  return leave;
}
