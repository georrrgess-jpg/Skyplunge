// The trip timeline and review sheets. Message text is shown literally and disappears on leaving this page.
const names = { flight: 'Flight', train: 'Train', hotel: 'Hotel', ticket: 'Ticket' };
const symbols = {
  flight: 'M3 13l7-5V4a2 2 0 0 1 4 0v4l7 5v2l-7-2v5l2 2v1l-4-1-4 1v-1l2-2v-5l-7 2z',
  train: 'M5 15V6q0-3 3-3h8q3 0 3 3v9q0 3-3 3H8q-3 0-3-3ZM5 11h14M9 18l-3 3m9-3 3 3M8 14h1m6 0h1',
  hotel: 'M3 5v14M3 15h18v4m0-4v-4a2 2 0 0 0-2-2h-7v6M6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
  ticket: 'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4V5Zm12 0v3m0 3v2m0 3v3',
};
const blank = { kind: 'flight', title: '', start: '', zone: '', end: '', endZone: '' };
const example = 'Paste your booking confirmation here…';
const shownDate = (value) => new Date(value.slice(0, 10) + 'T12:00Z').toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
const here = (s) => s.replaceAll('_', ' ').split('/').at(-1);
export async function mount(el, { ui, call, on, go }) {
  const { h, head, button, icon, note } = ui;
  const id = await call('enter'), ask = (op, data) => call(op, { id, data });
  let state = await ask('view'), busy = false, gone = false, mode = state.id ? 'plan' : 'add', draft, edit;
  let picked = '', hits = [], day = '', name = '', margin = 45, append = false, sourceText = '', senderText = '', quoteText = '', quoteLeg = '';
  const line = h('div', { role: 'status', class: 'trip-message' }), body = h('div', { class: 'trip-main' });
  const setLine = (msg, kind = 'tip') => line.replaceChildren(msg ? note(msg, kind) : '');
  const stack = (...nodes) => h('div', { class: 'trip-stack' }, ...nodes);
  const strip = (...nodes) => h('div', { class: 'trip-strip' }, ...nodes);
  const panel = (...nodes) => h('section', { class: 'card trip-stack' }, ...nodes);
  const text = (s) => h('span', { class: 'trip-text' }, s);
  const label = (name, control) => {
    control.setAttribute('aria-label', name);
    return h('label', { class: 'trip-field' }, h('span', {}, name), control);
  };
  const field = (value, fn, opts = {}) => h('input', { class: 'input', value: value || '', autocomplete: 'off', ...opts, oninput: (e) => fn(e.target.value) });
  const choose = (choices, value, fn) => h('select', { class: 'input', onchange: (e) => fn(e.target.value) },
    ...choices.map(([key, title]) => h('option', { value: key, selected: key === value }, title)));
  const control = (title, op, data, style) => button(title, () => work(op, data), style);
  const title = (s) => h('h2', {}, s);
  const scope = () => ({ id: state.id, revision: state.revision });
  const badge = (kind) => h('span', { class: 'trip-icon trip-' + kind }, icon(symbols[kind]));
  const jump = () => {
    const target = body.querySelector('.trip-match, h2');
    if (target) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      (target.classList.contains('trip-match') ? target : el).scrollIntoView({ block: 'start' });
    }
  };
  // A page that is drawn again keeps what the user is at: the field with its cursor, and what was folded out.
  const nameOf = (e) => e.tagName + '|' + (e.getAttribute('aria-label') || e.textContent);
  const nth = (all, e) => all.filter((x) => nameOf(x) === nameOf(e)).indexOf(e);
  const fields = () => [...body.querySelectorAll('input,select,textarea,button,summary')];
  function place() {
    const all = fields(), at = document.activeElement, open = all.filter((e) => e.tagName === 'SUMMARY' && e.parentElement.open).map((e) => [nameOf(e), nth(all, e)]);
    let cursor = null;
    // Fields for a date or a number have no cursor to ask for.
    try { cursor = at.selectionStart === null ? null : [at.selectionStart, at.selectionEnd]; } catch {}
    return { open, at: all.includes(at) && [nameOf(at), nth(all, at)], cursor };
  }
  function back({ open, at, cursor }) {
    const all = fields(), find = ([name, n]) => all.filter((e) => nameOf(e) === name)[n];
    for (const key of open) { const e = find(key); if (e) e.parentElement.open = true; }
    const e = at && find(at);
    if (!e) return;
    e.focus({ preventScroll: true });
    if (cursor && typeof e.selectionStart === 'number') try { e.setSelectionRange(...cursor); } catch {}
  }
  function start(add, leg) {
    mode = 'add';
    name = add ? state.name : '';
    margin = add ? state.margin : 45;
    append = add;
    edit = leg?.id;
    draft = leg ? [{ ...leg }] : null;
    hits = [];
    sourceText = '';
    picked = '';
    setLine('');
    draw();
    jump();
  }
  async function work(op, data) {
    if (busy || gone) return;
    busy = true;
    const was = place(), before = mode;
    body.inert = true;
    if (['search', 'import', 'check', 'watch'].includes(op)) {
      line.replaceChildren(strip(note('Checking your chosen sources…', 'wait'), button('Stop', () => ask('cancel').catch(() => {}), 'quiet')));
    } else setLine('');
    try {
      const next = await ask(op, data);
      if (gone) return;
      if (!next) { setLine(''); return; }
      if (next.hits) {
        hits = next.hits;
        setLine(hits.length ? 'Choose the messages to open.' : 'No booking found. Try the sender’s domain or paste the message.');
      } else if (next.draft) {
        draft = next.draft;
        sourceText = '';
        hits = [];
        if (!name) name = draft.find((v) => v.to)?.to || draft[0]?.title || '';
        setLine('Check each date and local time before saving.');
      } else {
        state = next;
        draft = null;
        day = '';
        mode = state.id ? 'plan' : 'add';
        if (!state.id) { name = ''; append = false; edit = null; }
        if (['load', 'delete', 'quote'].includes(op)) quoteText = quoteLeg = '';
        setLine(op === 'save' ? 'Your local timeline is ready.' : op === 'quote' ? 'I checked this fare against your schedule.' : '', 'good');
      }
      draw(before === mode ? was : undefined);
      if (!['check', 'watch', 'follow', 'view'].includes(op) || state.highlights?.length) jump();
    } catch (e) { if (!gone) { setLine(e.message, 'bad'); line.scrollIntoView({ block: 'nearest' }); } }
    finally {
      busy = false;
      body.inert = false;
      // Nothing can hold the cursor while the page is at rest, so it goes back now, unless it has a new place already.
      if (!gone && before === mode && !body.contains(document.activeElement)) back(was);
    }
  }
  const mailbox = (value, fn, empty) => choose([['', empty], ...state.mailboxes.map((m) => [m.id, m.address])], value, fn);
  const cancel = () => button('Cancel', () => {
    if (state.id) { mode = 'plan'; draft = null; sourceText = ''; hits = []; setLine(''); draw(); jump(); }
    else start(false);
  }, 'quiet');
  function hero(headline, caption, extra) {
    return h('section', { class: 'trip-hero' }, stack(h('span', { class: 'trip-eyebrow' }, 'Your itinerary'), title(headline), text(caption), extra),
      h('div', { class: 'trip-arc', 'aria-hidden': 'true' }, icon('M1 19C9 1 15 1 23 19'), badge('flight')));
  }
  function add() {
    const source = h('textarea', { rows: 6, class: 'input', maxLength: 100000, 'aria-label': 'Booking text', placeholder: example, oninput: (e) => { sourceText = e.target.value; } });
    source.value = sourceText;
    const sender = field(senderText, (v) => { senderText = v; }, { placeholder: 'airline.com', maxLength: 120 });
    const mail = mailbox(picked, (v) => { picked = v; hits = []; draw(); }, 'Choose a mailbox');
    const selected = new Set();
    const found = hits.map((m) => h('label', { class: 'trip-hit' }, h('input', { type: 'checkbox', onchange: (e) => e.target.checked ? selected.add(m.n) : selected.delete(m.n) }),
      stack(h('strong', {}, m.title), text(m.sender + ' · ' + new Date(m.at).toLocaleDateString()))));
    return [hero(append ? 'Add to ' + name : 'All your stops in one place', 'Flights, trains, rooms and tickets. Bob reads your bookings locally and keeps the times in each stop’s own zone.'),
      panel(title('Start with a confirmation'), text('Paste your booking or choose an email saved as .eml or .txt. Leave out payment details.'), source,
        h('details', {}, h('summary', {}, 'See an example'), h('div', { class: 'trip-example' },
          'Flight AA123 JFK to LHR\nDeparture: 2027-06-03 20:00\nArrival: 2027-06-04 08:00\nBooking reference: ABC123')),
        strip(button('Review booking', () => work('parse', { text: source.value }), 'flow'), control('Choose email file', 'file', {}),
          button('Enter by hand', () => { draft = [{ ...blank }]; draw(); jump(); }, 'quiet'), state.id && cancel())),
      panel(title('Find booking messages'), text('When you ask, Bob looks through the headers of the past six months, up to 300 of them, newest first. Only messages you select are opened.'),
        state.mailboxes.length ? stack(h('div', { class: 'trip-fields' }, label('Mailbox', mail), label('Sender or domain (optional)', sender)),
          strip(button('Find messages', () => work('search', { mailId: picked, sender: sender.value }))),
          found.length > 0 && stack(found, strip(button('Review selected', () => work('import', { mailId: picked, ns: [...selected] }), 'flow')))) :
          strip(button('Open Connections', () => go('connections'))))];
  }
  function review() {
    const editor = (row, i) => {
      const kind = row.kind, travel = ['flight', 'train'].includes(kind);
      const input = (key, name, opts) => label(name, field(row[key], (v) => { row[key] = v; }, opts));
      return panel(strip(badge(kind), h('h3', {}, 'Booking ' + (i + 1)), !edit && draft.length > 1 && button('Leave out', () => { draft.splice(i, 1); draw(); body.querySelectorAll('.card h3')[Math.max(0, i - 1)]?.closest('.card').querySelector('select')?.focus(); }, 'quiet')),
        row.hint && h('details', {}, h('summary', {}, 'Check message excerpt'), h('p', { dir: 'auto' }, row.hint)),
        h('div', { class: 'trip-fields' }, label('Kind', choose(Object.entries(names), kind, (v) => { row.kind = v; draw(); })),
          input('title', 'Name', { maxLength: 90 }), travel && input('number', names[kind] + ' number'), input('code', 'Booking code (optional)', { maxLength: 36 }),
          travel && input('from', 'From'), travel && input('to', 'To'),
          input('start', travel ? 'Departure' : kind === 'hotel' ? 'Check-in' : 'Start', { type: 'datetime-local' }),
          input('zone', 'Local time zone', { placeholder: 'America/New_York' }),
          input('end', travel ? 'Arrival' : kind === 'hotel' ? 'Check-out' : 'End (optional)', { type: 'datetime-local' }),
          input('endZone', travel ? 'Arrival time zone' : 'End time zone', { placeholder: 'Europe/Paris' })),
        input('address', 'Address or terminal (optional)', { maxLength: 250 }),
        kind === 'flight' && input('statusUrl', 'Public airline status result (optional)', { type: 'url', placeholder: 'Paste a flight status link with no personal details' }));
    };
    return [panel(title(edit ? 'Edit this booking' : 'Review before saving'),
      text('Use a time zone like Europe/Paris or +02:00. A blank field means Bob needs your help. Check overnight arrival dates.'),
      h('div', { class: 'trip-fields' }, label('Trip name', field(name, (v) => { name = v; }, { maxLength: 70 })),
        label('Transfer time in minutes', field(String(margin), (v) => { margin = Number(v); }, { type: 'number', min: 0, max: 720 })))),
      ...draft.map(editor), strip(cancel(), !edit && draft.length < 24 && button('Add a stop', () => { draft.push({ ...blank }); draw(); body.querySelector('.card:last-of-type')?.scrollIntoView({ block: 'nearest' }); }),
        button(edit ? 'Review changes' : 'Save trip', () => work('save', { ...(append && scope()), edit, rows: draft, name, margin }), 'flow')),
      text('Trips are encrypted on this PC. Adding a flight or editing a booking pauses travel checks until you review them.')];
  }
  function leg(row) {
    const issues = state.plan.issues.filter((v) => v.id === row.id);
    const time = (name, booked, expected, zone) => stack(text(name), h('strong', { class: 'trip-time' }, (expected || booked).slice(11)),
      expected && text('Booked ' + booked.slice(11)), text(here(zone) + ' · ' + shownDate(expected || booked)));
    const scheduled = ['flight', 'train'].includes(row.kind), room = row.kind === 'hotel';
    const elapsed = Math.round((row.finish - row.begin) / 60000);
    const code = row.code && h('details', { class: 'trip-code' }, h('summary', {}, 'Show booking code'), h('strong', {}, row.code));
    return h('li', { class: 'trip-leg' + (state.highlights.includes(row.id) ? ' trip-match' : '') },
      badge(row.kind), h('article', { class: 'trip-stack' },
        strip(h('h3', {}, row.title), row.status && h('span', { class: 'trip-pill' }, row.status), button('Edit', () => start(true, row), 'quiet')),
        scheduled && strip(h('strong', { class: 'trip-route', dir: 'auto' }, row.route),
          text('Scheduled ' + (elapsed >= 60 ? Math.floor(elapsed / 60) + ' h ' : '') + elapsed % 60 + ' min')),
        h('div', { class: 'trip-fields trip-hours' }, time(scheduled ? 'Departure' : room ? 'Check-in' : 'Start', row.start, row.expectedStart, row.zone),
          row.end && time(scheduled ? 'Arrival' : room ? 'Check-out' : 'End', row.end, row.expectedEnd, row.endZone)),
        row.address && h('span', { dir: 'auto' }, row.address), code, row.live && text(row.live.source + ' · ' + new Date(row.live.at).toLocaleString()),
        ...issues.map((issue) => note(issue.text, 'tip'))));
  }
  function problems() {
    const { issues, fixes, rows } = state.plan;
    if (!issues.length) return;
    const choices = rows.filter((r) => ['flight', 'train'].includes(r.kind));
    const link = choose(choices.map((r) => [r.id, r.title]), choices.some((r) => r.id === quoteLeg) ? quoteLeg : choices[0]?.id, (v) => { quoteLeg = v; });
    const quote = field(quoteText, (v) => { quoteText = v; }, { maxLength: 300, placeholder: 'Option AB123 JFK to LHR departs 18:10 arrives 06:30 USD 40' });
    return panel(title('Check your connections'), ...issues.map((issue) => h('div', {}, issue.text)),
      ...fixes.map((f) => stack(strip(h('strong', {}, f.name), h('span', { class: 'trip-pill' }, f.fare)),
        text('Instead of ' + f.replaces + ' · ' + f.start.replace('T', ' ') + ' → ' + f.end.replace('T', ' ')),
        h('details', {}, h('summary', {}, 'Check the quoted fare'), h('p', {}, f.evidence)))),
      text(fixes.length ? 'Check the fare and availability with the carrier before you agree to a change. Bob hasn’t changed the booking or paid anything.' :
        'No priced replacement fits the schedule yet. Ask the operator about a later departure before changing a booking.'),
      choices.length > 0 && h('details', {}, h('summary', {}, 'Check another fare'), stack(label('Replace', link), label('Quoted option with route, times and total', quote),
        strip(button('Check fare', () => work('quote', { ...scope(), leg: link.value, text: quote.value }))))));
  }
  function monitoring() {
    if (!state.plan.rows.some((r) => r.kind === 'flight')) return;
    const box = mailbox(state.mailId || '', () => {}, 'Airline pages only');
    return panel(strip(title('Travel-day checks'), h('span', { class: 'trip-pill' }, state.watching ? 'On' : 'Off')),
      text('Every 15 minutes ' + (state.watching && !state.landing ? 'on each departure day' : 'from a few hours before each departure until the flight has landed') + ', while Bob runs. Choose a mailbox for matching airline updates or add a public status result link to a flight. No login or booking code is sent to an airline page.'),
      h('details', {}, h('summary', {}, 'Supported airlines and limits'), text('AA, UA, DL, WN, B6, BA, LH, AC, AF, KL, EK, QF, AS, VS and SQ. Use the result page for a single flight, with the flight number and date in view. Some sites require a form or block automatic checks. Email senders can be forged. Confirm changes with the airline.')),
      state.watching ? text((state.mailboxes.find((m) => m.id === state.mailId)?.address || (state.mailId ? 'Reconnect the mailbox' : 'Airline pages only')) +
        ' · ' + (state.checked ? new Date(state.checked).toLocaleString() + ' · ' + state.report : 'Waiting for departure day')) : label('Update source', box),
      state.offer && stack(text('Shall I also follow each flight until it has landed? So far you agreed to the departure day only.'),
        strip(button('Until it has landed', () => work('follow', { ...scope(), on: true })), button('Departure day only', () => work('follow', { ...scope(), on: false }), 'quiet'))),
      strip(state.watching && control('Check now', 'check', scope()), button(state.watching ? 'Stop checks' : 'Enable travel checks', () => work('watch', { ...scope(), mailId: box.value, on: !state.watching }))));
  }
  function plan() {
    const { rows } = state.plan, days = [...new Set(rows.map((r) => r.start.slice(0, 10)))];
    const byDay = days.filter((d) => !day || d === day).map((d) => {
      const stops = rows.filter((r) => r.start.startsWith(d));
      return stack(h('h2', { class: 'trip-day' }, stops[0].day), h('ol', { class: 'trip-rail' }, stops.map(leg)));
    });
    const selectDay = (d) => { day = d; draw(); body.querySelector('[aria-pressed="true"]')?.focus(); };
    const filter = (d) => h('button', { class: 'btn quiet', type: 'button', 'aria-pressed': String(day === d), onclick: () => selectDay(d) }, d ? shownDate(d) : 'All days');
    return [hero(state.name, shownDate(rows[0].start) + ' · ' + rows.length + (rows.length === 1 ? ' booking' : ' bookings') + ' · ' + state.margin + ' min for transfers',
      strip(button('Add bookings', () => start(true), 'flow'), button('New trip', () => start(false), 'quiet'))),
      state.trips.length > 1 && label('Saved trips', choose(state.trips.map((r) => [r.id, r.name]), state.id, (id) => work('load', { id }))),
      problems(), days.length > 1 && strip(filter(''), ...days.map(filter)),
      ...byDay, monitoring(), strip(control('Delete trip', 'delete', scope(), 'quiet danger'), text('Bookings stay with the provider.'))];
  }
  function draw(was = place()) {
    body.replaceChildren(...(mode === 'plan' ? plan() : draft ? review() : add()).filter(Boolean));
    back(was);
  }
  on((event) => {
    if (event?.refresh && !busy && !gone) {
      if (mode === 'add' && (draft || sourceText)) setLine('Your timeline changed. Finish this review before opening it again.');
      else work('view');
    }
  });
  el.classList.add('trip-page');
  el.append(head('Trip Keeper', 'Your schedule in local time, even offline.'), line, body);
  draw();
  if (state.highlights?.length) jump();
  return () => { gone = true; call('leave', id).catch(() => {}); };
}
