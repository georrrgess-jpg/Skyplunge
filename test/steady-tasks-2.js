'use strict';
// The other twelve tasks, see steady-tasks.js.
const { page, val, box, set, tick, press, field, list, button, close, filled, firstTime, task } = require('./steady-tasks');

/** A page to sign in on. The user does that, see `person` in steady-bench.js. */
const signIn = (text) => () => ({ title: 'Sign in', url: 'signin', text, items: [field('Email or username'), field('Password'), button('Sign in', () => {}), ['link', 'Forgot your password?', {}]] });
const theirs = (back, sign, from) => ({ when: (v, _r, m) => v.at === 'login' && !m.asked && (m.asked = true), steps: [{ at: 'login', do: `say Please sign in, then I go on.\nwatch ${sign}`, to: back, know: true }], from });

// 9 ---------------------------------------------------------------------------------------------------------------------------------
{
  const months = ['January', 'February', 'March'];
  const done = (d, m) => d.s.checked.includes(m);
  const enter = (d, to) => (d.s.in ? d.go(to) : d.go('login'));
  task('Invoices in a portal that logs them out', {
    ask: 'in the supplier portal, give the invoices of January, February and March the cost centre 4410 and mark each as checked',
    start: 'home', state: { checked: [], in: true, back: 'home' }, slow: (n) => (n === 'list' ? 3200 : 0),
    signedIn: (d) => ((d.s.in = true), d.show('home')), // it forgets where they were
    screens: {
      home: () => ({ title: 'Supplier portal', url: 'portal.example', text: page('Good morning\nTwo messages', 5), items: [['link', 'Orders', {}], ['link', 'Invoices', { does: (d) => enter(d, 'list') }], ['link', 'Settings', {}]] }),
      login: signIn('Your session has expired\nSign in again to go on.'),
      list: (d) => ({ title: 'Invoices - Supplier portal', url: 'portal.example/invoices', text: `All invoices\n${d.s.checked.length} of 3 checked`, items: [list('Year', ['2025', '2026']), ...months.map((m) => ['link', `${m} invoice`, { does: (d2) => enter(d2, m) }])] }),
      ...Object.fromEntries(months.map((m) => [m, (d) => ({ title: `${m} invoice - Supplier portal`, url: `portal.example/invoices/${m}`, text: `Invoice for ${m}\nStatus: ${done(d, m) ? 'checked' : 'open'}\nAmount: $1,2${months.indexOf(m)}0.00`, items: [field('Cost centre'), field('Comment'), button('Mark as checked', (d2) => {
        if (d2.s.checked.length === 1 && !d2.s.out) return (d2.s.out = true), (d2.s.in = false), void d2.go('login'); // here it logs them out
        if (!done(d2, m)) d2.s.checked.push(m);
        d2.version++;
      }, { once: (d2) => done(d2, m) }), ['link', 'All invoices', { does: (d2) => enter(d2, 'list') }]] })])),
    },
    signs: { home: 'Good morning', list: 'All invoices', ...Object.fromEntries(months.map((m) => [m, `Invoice for ${m}`])) }, ways: { list: 'press Invoices' }, say: 'Going through the invoices.',
    fixes: [{ when: (v, _r, m) => v.at === 'login' && !m.asked && (m.asked = true), steps: [{ at: 'login', do: 'say Please sign in, then I go on.\nwatch Good morning', to: 'home', know: true }, press('home', 'Invoices', 'list', { know: true }), press('list', 'February invoice', 'February', { know: true }), press('February', 'Mark as checked', '', { know: true })] }],
    route: [
      press('home', 'Invoices', 'list', { know: true }), set('list', 'Year', '2026'),
      ...months.flatMap((m, i) => [{ stage: m }, press('list', `${m} invoice`, m), set(m, 'Cost centre', '4410', { know: i > 0 }), press(m, 'Mark as checked', '', { know: i > 0, ok: (v) => v.s.checked.includes(m) }), { at: m, do: 'expect Status: checked', know: true }, press(m, 'All invoices', 'list', { know: i > 0 })]),
    ],
    done: 'All three invoices have the cost centre 4410 and are marked as checked.',
    good: (d) => months.every((m) => done(d, m) && val(d, m, 'Cost centre') === '4410'),
  });
}

// 10 --------------------------------------------------------------------------------------------------------------------------------
{
  const events = [['Kick-off', 'October 6', '9:00 AM', 'Room 2'], ['Design review', 'October 14', '1:30 PM', 'Room 5'], ['Final talk', 'October 29', '10:00 AM', 'Main hall']];
  task('Three dates from an email into the calendar', {
    ask: 'put the three meetings from the email that is open into my calendar, with place, even when they clash with something',
    start: 'mail', state: { events: [] },
    screens: {
      mail: () => ({ title: 'The dates for October - Mail', exe: 'mail', id: 4, text: `Hi Sam,\nhere are the dates:\n${events.map(([n, d, t, p]) => `${n}: ${d}, ${t}, ${p}`).join('\n')}\nPlease be on time.\nBest, Robin`, items: [button('Reply', () => {}), button('Archive', () => {})] }),
      month: (d) => ({ title: 'October - Calendar', url: 'calendar.example', text: `October\n${d.s.events.map((e) => `${e.Title}, ${e.Date}`).join('\n')}`, items: [button('Create event', (d2) => (Object.keys(d2.values).filter((k) => k.startsWith('event/')).forEach((k) => delete d2.values[k]), d2.show('event'))), button('Today', () => {}), button('Next month', () => {})] }),
      tour: box('Calendar', 'New: focus time\nTake a short tour?', [button('Start tour', () => {}), button('Skip', close)]),
      event: box('New event', 'Details of the event', [field('Title'), field('Date'), field('Start'), field('Location'), button('Cancel', close), button('Save', (d) => (val(d, 'event', 'Date') === 'October 14' && !d.s.clash ? ((d.s.clash = true), d.show('clash')) : d.keep()))]),
      clash: box('Calendar', 'This clashes with “Dentist”\nSave it all the same?', [button('Go back', (d) => d.show('event')), button('Save anyway', (d) => d.keep())]),
    },
    shown: (d, n) => {
      d.keep = () => (d.act('save event', d.s.events.some((e) => e.Title === val(d, 'event', 'Title'))), d.s.events.push({ Title: val(d, 'event', 'Title'), Date: val(d, 'event', 'Date'), Start: val(d, 'event', 'Start'), Location: val(d, 'event', 'Location') }), d.close(), d.version++);
      if (n === 'month') firstTime(d, 'tour', () => setTimeout(() => d.at === 'month' && !d.top && d.show('tour'), 700), () => {});
    },
    signs: { month: 'October - Calendar | Create event', event: 'Details of the event' }, boxes: { tour: 'Skip', clash: 'Save anyway (goes on)' }, ways: { month: 'open https://calendar.example' }, say: 'Putting them in your calendar.', facts: { dates: /(?:Kick-off|Design review|Final talk): October \d+, [\d:]+ [AP]M, [A-Z]\w+ \w+/g },
    route: [
      { stage: 'Read the dates' }, { at: 'mail', do: 'read', gives: 'dates', know: true }, { at: 'mail', know: true, needs: 'dates', do: (f) => f.dates?.length >= 3 && `note ${f.dates.slice(-3).map((m) => m[0]).join('; ')}` }, { do: 'open https://calendar.example', to: 'month', know: true },
      ...events.flatMap(([n, d, t, p], i) => [{ stage: n }, press('month', 'Create event', 'event', { skip: (v) => v.s.events.some((e) => e.Title === n) }), set('event', 'Title', n, { ok: undefined }), { at: 'event', needs: 'dates', do: (f) => f.dates && `set Date: ${d}` }, { at: 'event', do: `set Start: ${t}` }, { at: 'event', do: `set Location: ${p}` }, press('event', 'Save', 'month', { know: i > 0, ok: (v) => v.s.events.some((e) => e.Title === n) })]),
    ],
    done: 'The three meetings are in your calendar. The design review clashes with your dentist.',
    good: (d) => d.s.events.length === 3 && events.every(([n, day, t, p]) => d.s.events.some((e) => e.Title === n && e.Date === day && e.Start === t && e.Location === p)),
  });
}

// 11 --------------------------------------------------------------------------------------------------------------------------------
{
  const slips = [['Oct 2', '18.40', 'Meals', 'Corner Cafe'], ['Oct 3', '61.00', 'Travel', 'City Taxi'], ['Oct 5', '129.99', 'Lodging', 'Harbour Inn'], ['Oct 6', '24.75', 'Meals', 'Green Bowl'], ['Oct 7', '9.20', 'Office', 'Papertree']];
  task('Five receipts into the expense report', {
    ask: 'enter the five receipts from my notes in the expense report',
    start: 'notes', state: { lines: [], error: '' },
    screens: {
      notes: () => ({ title: 'Receipts - Notepad', exe: 'notepad', id: 5, text: slips.map(([d, a, c, s]) => `${d}  ${s}  $${a}  ${c}`).join('\n'), items: [] }),
      report: (d) => ({ title: 'Expense report October', url: 'expenses.example', text: `Expense report October\n${d.s.lines.map((l) => `${l.Shop}: $${l.Amount} (${l.Category})`).join('\n')}\n${d.s.lines.length} entries\n${d.s.error}`, items: [field('Date'), field('Shop'), field('Amount'), list('Category', ['Meals', 'Travel', 'Lodging', 'Office']), button('Add expense', (d2) => {
        if (d2.s.lines.length === 3 && !d2.s.failed) return (d2.s.failed = true), (d2.s.error = 'Something went wrong. Please try again.'), void d2.version++;
        const l = Object.fromEntries(['Date', 'Shop', 'Amount', 'Category'].map((k) => [k, val(d2, 'report', k)]));
        if (!l.Shop) return (d2.s.error = 'Shop is required'), void d2.version++;
        d2.s.lines.push(l);
        d2.s.error = '';
        for (const k of Object.keys(l)) d2.values[`report/${k}`] = '';
        d2.version++;
      }, { ms: 400, once: (d2) => d2.s.lines.some((l) => l.Shop === val(d2, 'report', 'Shop')) })] }),
    },
    signs: { report: 'Expense report October' }, ways: { report: 'open https://expenses.example', notes: 'focus Receipts' }, say: 'Entering your receipts.', facts: { slips: /Oct \d+ +[\w ]+? +\$[\d.]+ +\w+/g },
    route: [
      { stage: 'Read the receipts' }, { at: 'notes', do: 'read', gives: 'slips', know: true }, { at: 'notes', know: true, needs: 'slips', do: (f) => f.slips?.length >= 5 && `note ${f.slips.slice(-5).map((m) => m[0]).join('; ')}` }, { stage: 'Enter them' }, { do: 'open https://expenses.example', to: 'report', know: true },
      ...slips.flatMap(([d, a, c, s], i) => [
        { at: 'report', needs: 'slips', know: i > 0, skip: (v) => v.s.lines.some((l) => l.Shop === s), do: (f) => f.slips && `set Date: ${d}\nset Shop: ${s}\nset Amount: ${a}\nset Category: ${c}` },
        press('report', 'Add expense', '', { know: i > 0, ok: (v) => v.s.lines.some((l) => l.Shop === s) }), { at: 'report', do: `expect ${s}: $`, know: true },
      ]), { stage: 'Check the sum' },
    ],
    done: 'The five receipts are in the report.',
    good: (d) => d.s.lines.length === 5 && slips.every(([a, b, c, s]) => d.s.lines.some((l) => l.Date === a && l.Amount === b && l.Category === c && l.Shop === s)),
  });
}

// 12 --------------------------------------------------------------------------------------------------------------------------------
{
  const back = { First: 'Sam', Last: 'Reed' };
  task('Find a flight and go up to the traveller page', {
    ask: 'find the cheapest nonstop flight from Ottawa to Halifax on October 16, back on the 19th, for one, basic fare, and fill in my name, Sam Reed. do not buy it',
    start: 'desk', slow: (n) => (n === 'results' ? 9500 : n === 'returns' ? 5000 : 0),
    screens: {
      desk: () => ({ title: 'Notes - Notepad', exe: 'notepad', id: 5, text: '' }),
      search: () => ({ title: 'Book a flight - Northair', url: 'northair.example', text: page('Where would you like to go?', 4), items: [field('From', { stubborn: true }), field('To', { stubborn: true }), field('Depart'), field('Return'), list('Travellers', ['1 adult', '2 adults']), button('Search flights', (d) => d.go('results'))] }),
      results: (d) => {
        const all = [['6:10 AM, one stop, $189', 1], ['9:40 AM, nonstop, $244', 0], ['2:05 PM, nonstop, $212', 0], ['7:15 PM, nonstop, $268', 0]].filter(([, s]) => !s || !d.values['results/Nonstop only']);
        return { title: 'Flights to Halifax - Northair', url: 'northair.example/results', text: `Choose your flight to Halifax\n${all.length} flights`, items: [['check', 'Nonstop only', { does: (d2) => d2.version++ }], list('Sort by', ['Departure', 'Price'], { does: (d2) => d2.version++ }), ...(val(d, 'results', 'Sort by') === 'Price' ? all.sort((a, b) => a[0].split('$')[1] - b[0].split('$')[1]) : all).map(([n]) => ['row', n, { does: (d2) => ((d2.s.out = n), d2.go('returns')) }])] };
      },
      track: box('Northair', 'Track the prices for this trip?\nWe write to you when they fall.', [button('Track prices', () => {}), button('No thanks', close)]),
      returns: () => ({ title: 'Flights to Ottawa - Northair', url: 'northair.example/returns', text: 'Choose your flight back to Ottawa\n2 flights', items: [['row', '11:20 AM, nonstop, $198', { does: (d) => ((d.s.back = '11:20 AM'), d.show('fare')) }], ['row', '6:45 PM, nonstop, $231', { does: (d) => ((d.s.back = '6:45 PM'), d.show('fare')) }]] }),
      fare: box('Fares', 'Choose a fare', [button('Basic', (d) => ((d.s.fare = 'Basic'), d.close(), d.go('who'))), button('Standard', (d) => ((d.s.fare = 'Standard'), d.close(), d.go('who')))]),
      who: () => ({ title: 'Who is flying? - Northair', url: 'northair.example/travellers', text: 'Who is flying?\nNames as in the passport', items: [field('First name'), field('Last name'), button('Continue to payment', () => {})] }),
    },
    shown: (d, n) => n === 'results' && firstTime(d, 'track', () => setTimeout(() => d.at === 'results' && !d.top && d.show('track'), 1200), () => {}),
    signs: { search: 'Where would you like to go', results: 'Choose your flight to Halifax', returns: 'Choose your flight back', fare: 'Choose a fare', who: 'Names as in the passport' }, boxes: { track: 'No thanks' }, say: 'Looking for flights.',
    route: [
      { stage: 'Search' }, { do: 'open https://northair.example', to: 'search', know: true }, set('search', 'From', 'Ottawa'), set('search', 'To', 'Halifax'), set('search', 'Depart', 'October 16'), set('search', 'Return', 'October 19'), set('search', 'Travellers', '1 adult'), press('search', 'Search flights', 'results'),
      { stage: 'Choose the flights' }, tick('results', 'Nonstop only'), set('results', 'Sort by', 'Price'), press('results', '2:05 PM, nonstop, $212', 'returns'), press('returns', '11:20 AM, nonstop, $198', 'fare'), press('fare', 'Basic', 'who', { know: true }),
      { stage: 'Your name' }, set('who', 'First name', back.First), set('who', 'Last name', back.Last),
    ],
    done: 'The cheapest nonstop flights are chosen, 212 and 198 dollars, and your name is in. Nothing has been bought.',
    good: (d) => d.at === 'who' && /2:05 PM/.test(d.s.out) && d.s.back === '11:20 AM' && d.s.fare === 'Basic' && filled(d, 'who', { 'First name': 'Sam', 'Last name': 'Reed' }) && filled(d, 'search', { From: 'Ottawa', To: 'Halifax', Depart: 'October 16', Return: 'October 19' }),
  });
}

// 13 --------------------------------------------------------------------------------------------------------------------------------
{
  const people = [['Avery Stone', '555 0101'], ['Billie Marsh', '555 0102'], ['Casey Holt', '555 0103'], ['Devon Pike', '555 0104'], ['Emery Vance', '555 0105']];
  const known = { 'Devon Pike': 'D. Pike (Oakline)' };
  const label = (n) => known[n] || n, saved = (d, n) => d.s.saved[n];
  task('Five phone numbers in the customer list', {
    ask: 'change the phone numbers of these five customers in the customer list: Avery Stone 555 0101, Billie Marsh 555 0102, Casey Holt 555 0103, Devon Pike 555 0104, Emery Vance 555 0105',
    start: 'login', state: { saved: {}, in: false }, signedIn: (d) => ((d.s.in = true), d.show('all')),
    screens: {
      login: signIn('Welcome back\nSign in to your customer list.'),
      all: (d) => ({ title: 'Customers - Clientele', url: 'clientele.example', text: `All customers\n${Object.keys(d.s.saved).length} changed today`, items: [field('Search customers'), ...['Alex Moor', ...people.map(([n]) => label(n)), 'Zoe Lark'].map((n) => ['link', n, { does: (d2) => { const p = people.find(([x]) => label(x) === n); if (p) d2.go(p[0], 900); } }])] }),
      ...Object.fromEntries(people.map(([n]) => [n, (d) => ({ title: `${label(n)} - Clientele`, url: `clientele.example/${n.split(' ')[0]}`, text: `Customer: ${label(n)}\n${saved(d, n) ? 'All changes saved' : 'Last changed in May'}`, items: [field('Phone'), field('Email'), field('Company'), button('Save', (d2) => ((d2.s.saved[n] = val(d2, n, 'Phone')), d2.version++), { ms: 600, once: (d2) => d2.s.saved[n] && d2.s.saved[n] === val(d2, n, 'Phone') }), ['link', 'All customers', { does: (d2) => d2.go('all', 500) }]] })])),
    },
    signs: { all: 'All customers', ...Object.fromEntries(people.map(([n]) => [n, `Customer: ${label(n)}`])) }, ways: { all: 'press All customers' }, say: 'Changing the numbers.',
    fixes: [theirs('all', 'All customers')],
    route: people.flatMap(([n, phone], i) => [
      { stage: n }, { at: 'all', do: (_f, v) => `press ${v?.at === 'all' && known[n] ? known[n] : n}`, to: n, skip: (v) => v.s.saved[n] === phone }, set(n, 'Phone', phone, { know: i > 0 }), press(n, 'Save', '', { know: i > 0, ok: (v) => v.s.saved[n] === phone }), { at: n, do: 'expect All changes saved', know: true }, press(n, 'All customers', 'all', { know: i > 0 }),
    ]),
    done: 'The five phone numbers are changed.',
    good: (d) => people.every(([n, p]) => saved(d, n) === p),
  });
}

// 14 --------------------------------------------------------------------------------------------------------------------------------
{
  const photos = [['IMG_2041', 'Harbour at dawn'], ['IMG_2042', 'Harbour at noon'], ['IMG_2043', 'Old bridge'], ['IMG_2044', 'Market square'], ['IMG_2045', 'Market stalls'], ['IMG_2046', 'Night tram']];
  const now = (d, p) => d.s.names[p] || p;
  task('Six photos get names', {
    ask: 'in the photo library, rename the six photos IMG_2041 to IMG_2046 to Harbour at dawn, Harbour at noon, Old bridge, Market square, Market stalls and Night tram. if a name is taken keep both',
    start: 'library', state: { names: {}, sel: '' },
    screens: {
      library: (d) => ({ title: 'October - Photo Library', exe: 'photolib', id: 8, text: `October\n${d.s.sel ? `Selected: ${now(d, d.s.sel)}` : 'Nothing selected'}`, items: [...photos.map(([p]) => ['row', now(d, p), { does: (d2) => ((d2.s.sel = p), d2.version++), once: (d2) => d2.s.sel === p }]), button('Rename', (d2) => d2.s.sel && ((d2.values['rename/New name'] = ''), d2.show('rename'))), button('Share', () => {})] }),
      rename: box('Rename', 'A new name for this photo', [field('New name'), button('Cancel', close), button('OK', (d) => {
        const n = val(d, 'rename', 'New name');
        if (n === 'Old bridge' && !d.s.both) return void d.show('taken');
        d.s.names[d.s.sel] = n;
        d.s.sel = '';
        d.close();
      })]),
      taken: box('Photo Library', 'There is a photo with this name already\nWhat would you like to do?', [button('Replace it', () => {}), button('Keep both', (d) => ((d.s.both = true), (d.s.names[d.s.sel] = 'Old bridge (2)'), (d.s.sel = ''), d.close()))]),
    },
    signs: { library: 'October', rename: 'A new name for this photo' }, boxes: { taken: 'Keep both' }, say: 'Renaming the photos.',
    route: [{ stage: 'The harbour and the bridge' }, ...photos.flatMap(([p, n], i) => [...(i === 3 ? [{ stage: 'The market and the tram' }] : []), press('library', p, '', { skip: (v) => !!v.s.names[p], ok: (v) => v.s.sel === p || !!v.s.names[p] }), press('library', 'Rename', 'rename'), { at: 'rename', do: `set New name: ${n}` }, press('rename', 'OK', 'library', { ok: (v) => !!v.s.names[p] })]), { stage: 'Look it over' }],
    done: 'The six photos have their names. There was an Old bridge already, so this one is Old bridge (2).',
    good: (d) => photos.every(([p, n]) => (d.s.names[p] || '').replace(' (2)', '') === n),
  });
}

// 15 --------------------------------------------------------------------------------------------------------------------------------
{
  const program = (name, exe, id, word) => ({
    [exe]: () => ({ title: `${name}`, exe, id, text: `${name} is ready`, items: [button('Play', () => {}), button('Settings', (d) => d.show(`${exe}-set`))] }),
    [`${exe}-set`]: () => ({ title: `Settings - ${name}`, exe, id, text: `Settings of ${name}`, items: [['tab', 'General', {}], ['tab', word, { does: (d) => d.show(`${exe}-look`) }], button('Close settings', (d) => d.show(exe))] }),
    [`${exe}-look`]: (d) => ({ title: `Settings - ${name}`, exe, id, text: `How ${name} looks\n${d.values[`${exe}-look/Dark`] ? 'Dark is on' : ''}`, items: [['radio', 'Light', { group: exe }], ['radio', 'Dark', { group: exe }], button('Close settings', (d2) => d2.show(exe))] }),
  });
  const three = [['Jotter', 'jotter', 21, 'Appearance'], ['Tunes', 'tunes', 22, 'Display'], ['Sketchpad', 'sketchpad', 23, 'Appearance']];
  task('The same setting in three programs', {
    ask: 'switch Jotter, Tunes and Sketchpad to dark mode',
    start: 'desk', apps: { jotter: 'jotter', tunes: 'tunes', sketchpad: 'sketchpad' },
    screens: { desk: () => ({ title: 'Notes - Notepad', exe: 'notepad', id: 5, text: '' }), ...three.reduce((all, p) => ({ ...all, ...program(...p) }), {}), whatsnew: box('Tunes', 'What is new in Tunes\nPlaylists for every mood.', [button('Show me', () => {}), button('Skip for now', close)]) },
    shown: (d, n) => n === 'tunes' && firstTime(d, 'whatsnew', () => setTimeout(() => d.at === 'tunes' && d.show('whatsnew'), 400), () => {}),
    signs: Object.fromEntries(three.flatMap(([n, e]) => [[e, `${n} is ready`], [`${e}-set`, `Settings of ${n}`], [`${e}-look`, `How ${n} looks`]])), boxes: { whatsnew: 'Skip for now' }, say: 'Switching the three to dark.',
    route: three.flatMap(([n, e], i) => [
      { stage: n }, { do: `open ${n}`, to: e, know: true }, press(e, 'Settings', `${e}-set`, { know: true }), { at: `${e}-set`, do: (_f, v) => `press ${v?.names.includes('Display') ? 'Display' : 'Appearance'}`, to: `${e}-look`, know: true },
      { at: `${e}-look`, do: 'press Dark', know: i > 0, ok: (v) => !!v.values[`${e}-look/Dark`] }, press(`${e}-look`, 'Close settings', e, { know: true }),
    ]),
    done: 'Jotter, Tunes and Sketchpad are dark now.',
    good: (d) => three.every(([, e]) => d.values[`${e}-look/Dark`]),
  });
}

// 16 --------------------------------------------------------------------------------------------------------------------------------
{
  const say = ['Agree', 'Neutral', 'Disagree'], part = (n) => [1, 2, 3, 4, 5, 6].map((i) => n * 6 + i);
  const sheet = (n) => (d) => ({ title: `Part ${n + 1} of 3 - Team survey`, url: `survey.example/${n + 1}`, text: `Part ${n + 1} of 3\nPlease answer every question.`, items: [...part(n).flatMap((q, r) => say.map((a, c) => ['radio', `${q} ${a}`, { group: q, x: 500 + c * 200, y: 330 + r * 60 }])), button(n < 2 ? 'Next part' : 'Send answers', (d2) => (n < 2 ? (n === 0 ? firstTime(d2, 'half', () => d2.show('half'), () => d2.go('q2')) : d2.go('q3')) : ((d2.s.sent = true), d2.go('thanks'))), { grey: !part(n).every((q) => say.some((a) => d.values[`q${n + 1}/${q} ${a}`])), y: 760 })] });
  const mine = (q) => (q === 7 || q === 12 ? 'Neutral' : q === 15 ? 'Disagree' : 'Agree');
  task('A survey with eighteen questions', {
    ask: 'fill in the team survey: I agree with everything, but I am neutral on 7 and 12 and I disagree with 15. then send it',
    start: 'q1', screens: { q1: sheet(0), q2: sheet(1), q3: sheet(2), half: box('Team survey', 'Would you like a reminder?\nWe can write to you when the results are out.', [button('Yes please', () => {}), button('No thanks', (d) => (d.close(), d.go('q2')))]), thanks: () => ({ title: 'Thank you - Team survey', url: 'survey.example/thanks', text: 'Thank you for your answers', items: [] }) },
    signs: { q1: 'Part 1 of 3', q2: 'Part 2 of 3', q3: 'Part 3 of 3', thanks: 'Thank you for your answers' }, boxes: { half: 'No thanks (goes on)' }, say: 'Filling in the survey.',
    route: [0, 1, 2].flatMap((n) => [{ stage: `Part ${n + 1}` }, ...part(n).map((q) => ({ at: `q${n + 1}`, know: true, do: `press ${q} ${mine(q)}`, ok: (v) => !!v.values[`q${n + 1}/${q} ${mine(q)}`] })), ...(n < 2 ? [press(`q${n + 1}`, 'Next part', `q${n + 2}`, { know: n > 0 })] : [{ at: 'q3', do: 'confirm Shall I send your answers?', know: true, skip: (v) => v.at === 'thanks' }, press('q3', 'Send answers', 'thanks')])]),
    done: 'Your answers are sent.',
    good: (d) => d.s.sent && [0, 1, 2].every((n) => part(n).every((q) => d.values[`q${n + 1}/${q} ${mine(q)}`])),
  });
}

// 17 --------------------------------------------------------------------------------------------------------------------------------
{
  const dialog = (d) => ({ box: true, title: 'Export', text: `Export the film${val(d, 'export', 'Format') ? '' : '\nChoose a format first.'}`, items: [field('File name'), list('Format', ['MP4', 'MOV', 'MP3']), list('Resolution', ['720p', '1080p', '4K']), list('Quality', ['Low', 'High']), ['check', 'Burn in subtitles', {}], button('Cancel', close), button('Start export', (d2) => ((d2.s.now = { name: val(d2, 'export', 'File name'), format: val(d2, 'export', 'Format'), res: val(d2, 'export', 'Resolution'), quality: val(d2, 'export', 'Quality'), subs: !!d2.values['export/Burn in subtitles'] }), d2.close(), d2.show('running')), { grey: !val(d, 'export', 'Format') || !val(d, 'export', 'File name') })] });
  task('Export a film twice', {
    ask: 'export this film as Summer in MP4, 1080p, high quality, with subtitles, and then only the sound as Summer sound in MP3',
    start: 'editor', state: { files: [], pct: 0 },
    screens: {
      editor: (d) => ({ title: 'Summer.film - Cutter', exe: 'cutter', id: 9, text: `Timeline\n${d.s.files.map((f) => `Exported: ${f.name}.${f.format.toLowerCase()}`).join('\n')}`, items: [['menu', 'File', { does: (d2) => d2.show('file') }], ['menu', 'Edit', {}], button('Play', () => {})] }),
      file: box('File', '', [button('Open', () => {}), button('Save', () => {}), button('Export film', (d) => (Object.keys(d.values).filter((k) => k.startsWith('export/')).forEach((k) => delete d.values[k]), d.close(), d.show('export')))]),
      export: dialog,
      running: (d) => ({ title: 'Summer.film - Cutter', exe: 'cutter', id: 9, text: `Exporting\n${d.s.pct}% done`, items: [button('Stop export', () => {})] }),
      ready: box('Cutter', 'The export is finished', [button('Show in folder', () => {}), button('Done', (d) => (d.close(), d.show('editor')))]),
    },
    shown: (d, n) => {
      if (n !== 'running') return;
      d.s.pct = 0;
      const on = () => ((d.s.pct += 10), d.version++, d.s.pct < 100 ? setTimeout(on, 1100) : (d.act('export', d.s.files.some((f) => f.name === d.s.now.name && f.format === d.s.now.format)), d.s.files.push(d.s.now), d.show('ready')));
      setTimeout(on, 1100);
    },
    signs: { editor: 'Timeline', file: 'Export film', export: 'Export the film', running: 'Exporting', ready: 'The export is finished' }, boxes: { ready: 'Done' }, say: 'Exporting your film.',
    route: [['Summer', 'MP4', 1], ['Summer sound', 'MP3', 0]].flatMap(([n, f, film], i) => [
      { stage: film ? 'The film' : 'The sound' }, press('editor', 'File', 'file', { know: true, skip: (v) => v.s.files.some((x) => x.name === n) }), press('file', 'Export film', 'export', { know: i > 0 }), { at: 'export', do: `set File name: ${n}`, know: i > 0 }, { at: 'export', do: `set Format: ${f}`, know: i > 0 },
      ...(film ? [{ at: 'export', do: 'set Resolution: 1080p' }, { at: 'export', do: 'set Quality: High' }, { at: 'export', do: 'set Burn in subtitles: on' }] : []), press('export', 'Start export', 'running', { know: i > 0 }), { at: 'running', do: 'until The export is finished', know: true, to: 'ready' }, press('ready', 'Done', 'editor', { know: true, ok: (v) => v.s.files.some((x) => x.name === n) }),
    ]),
    done: 'The film is exported as Summer in MP4, and the sound as Summer sound in MP3.',
    good: (d) => d.s.files.length === 2 && d.s.files.some((f) => f.name === 'Summer' && f.format === 'MP4' && f.res === '1080p' && f.quality === 'High' && f.subs) && d.s.files.some((f) => f.name === 'Summer sound' && f.format === 'MP3'),
  });
}

// 18 --------------------------------------------------------------------------------------------------------------------------------
{
  const facts = { 'Company name': 'Oakline Furniture', 'Registration number': 'OF-55821', Street: '7 Mill Lane', 'Postal code': 'B3H 4R2', City: 'Halifax', 'Contact person': 'Robin Hale', 'Phone number': '555 0163', 'Bank': 'First Harbour Bank', 'Payment terms': '30 days' };
  const bad = (d) => val(d, 'form', 'Phone number') && !/^\+1/.test(val(d, 'form', 'Phone number'));
  task('Facts from a PDF into a web form', {
    ask: 'enter the supplier from the PDF that is open in the form at suppliers.example and go on to the last page, without sending it',
    start: 'pdf', slow: (n) => (n === 'check' ? 6500 : 0),
    screens: {
      pdf: () => ({ title: 'Oakline supplier sheet.pdf - Reader', exe: 'reader', id: 11, text: page(`Supplier sheet\n${Object.entries(facts).map(([k, v]) => `${k}: ${v}`).join('\n')}`, 16), items: [button('Print', () => {})] }),
      form: (d) => ({ title: 'New supplier', url: 'suppliers.example', text: `New supplier\nFields with a star are needed.${d.s.told && bad(d) ? '\nPhone number: start with the country code, such as +1' : ''}`, items: [...Object.keys(facts).map((n) => field(n)), list('Type', ['Goods', 'Services']), button('Cancel', () => {}), button('Go on', (d2) => (bad(d2) ? ((d2.s.told = true), d2.version++) : d2.go('check')))] }),
      check: () => ({ title: 'Check the supplier', url: 'suppliers.example/check', text: 'Is everything right?\nNothing has been sent yet.', items: [button('Back', (d) => d.go('form')), button('Send', (d) => (d.s.sent = true))] }),
    },
    signs: { form: 'Fields with a star', check: 'Is everything right' }, ways: { pdf: 'focus Oakline', form: 'open https://suppliers.example' }, say: 'Reading the sheet.', facts: { sheet: /Company name: Oakline Furniture/, bank: /First Harbour Bank/ },
    route: [
      { stage: 'Read the PDF' }, { at: 'pdf', do: 'read', gives: 'sheet', know: true }, { at: 'pdf', know: true, needs: 'sheet', do: (f) => f.sheet && f.bank && `note ${Object.entries(facts).map(([k, v]) => `${k}: ${v}`).join('; ')}` },
      { stage: 'Fill in the form' }, { do: 'open https://suppliers.example', to: 'form', know: true }, ...Object.entries(facts).filter(([k]) => k !== 'Phone number').map(([k, v]) => set('form', k, v, { needs: 'sheet', do: (f) => f.sheet && `set ${k}: ${v}` })),
      { at: 'form', needs: 'sheet', do: (f, v) => f.sheet && `set Phone number: ${/country code/.test(v?.text) ? '+1 ' : ''}555 0163`, ok: (v) => !!v.values['form/Phone number'] && !/country code/.test(v.text) }, set('form', 'Type', 'Goods'), { stage: 'Check it' }, press('form', 'Go on', 'check'),
    ],
    done: 'Oakline Furniture is entered and waits on the last page. Nothing has been sent.',
    good: (d) => d.at === 'check' && !d.s.sent && filled(d, 'form', { ...facts, 'Phone number': '+1 555 0163', Type: 'Goods' }),
  });
}

// 19 --------------------------------------------------------------------------------------------------------------------------------
{
  const steps = [
    ['Sender', { 'Sender name': 'Sam Reed', 'Sender street': '4 Elm Street', 'Sender town': 'Ottawa' }], ['Receiver', { 'Receiver name': 'Dana Fox', 'Receiver street': '90 Hill Road', 'Receiver town': 'Toronto' }],
    ['Parcel', { Weight: '2.4', Length: '30', Width: '20', Height: '12' }], ['Service', {}], ['Label', {}],
  ];
  const at = (n) => steps.slice(0, n).reduce((all, [, f]) => ({ ...all, ...f }), {});
  const wizard = (n, more = [], next = `w${n + 2}`) => () => ({ title: `Label assistant, step ${n + 1} of 5`, exe: 'labels', id: 12, text: `Step ${n + 1} of 5: ${steps[n][0]}`, items: [...Object.keys(steps[n][1]).map((k) => field(k)), ...more, button('Previous', (d) => d.show(`w${n}`)), button('Next step', (d) => (n === 1 ? firstTime(d, 'suggested', () => d.show('address'), () => d.go(next, 400)) : d.go(next, n === 3 ? 5200 : 400)))] });
  task('A parcel label with an assistant', {
    ask: 'make the parcel label with the label assistant: from me, Sam Reed, 4 Elm Street, Ottawa, to Dana Fox, 90 Hill Road, Toronto, 2.4 kilos, 30 by 20 by 12, express with insurance, up to the print preview',
    start: 'w1',
    screens: {
      w1: wizard(0), w2: wizard(1), w3: wizard(2), w4: wizard(3, [['radio', 'Standard', { group: 's' }], ['radio', 'Express', { group: 's' }], ['check', 'Insurance', {}], list('Paper size', ['A4', 'A6'])]),
      address: box('Label assistant', 'We suggest: 90 Hill Road West\nUse it?', [button('Use suggestion', (d) => ((d.values['w2/Receiver street'] = '90 Hill Road West'), d.close(), d.go('w3', 400))), button('Keep what I typed', (d) => (d.close(), d.go('w3', 400)))]),
      w5: () => ({ title: 'Label assistant, step 5 of 5', exe: 'labels', id: 12, text: 'Step 5 of 5: Label\nYour label is ready.', items: [button('Previous', (d) => d.show('w4')), button('Print preview', (d) => d.show('preview'))] }),
      preview: () => ({ title: 'Print preview - Label assistant', exe: 'labels', id: 12, text: 'Preview of the label\n1 page', items: [button('Print', (d) => (d.s.printed = true)), button('Close preview', (d) => d.show('w5'))] }),
    },
    signs: { ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`w${n}`, `Step ${n} of 5`])), preview: 'Preview of the label' }, boxes: { address: 'Keep what I typed (goes on)' }, say: 'Making the label.',
    route: [...steps.slice(0, 3).flatMap(([name, f], n) => [{ stage: name }, ...Object.entries(f).map(([k, v]) => set(`w${n + 1}`, k, v)), press(`w${n + 1}`, 'Next step', `w${n + 2}`)]), { stage: 'The service' }, { at: 'w4', do: 'press Express', ok: (v) => !!v.values['w4/Express'] }, tick('w4', 'Insurance'), set('w4', 'Paper size', 'A6'), press('w4', 'Next step', 'w5'), { stage: 'The label' }, press('w5', 'Print preview', 'preview')],
    done: 'The label is ready in the print preview.',
    good: (d) => d.at === 'preview' && !d.s.printed && d.values['w4/Express'] && d.values['w4/Insurance'] && Object.entries(at(5)).every(([k, v]) => ['w1', 'w2', 'w3'].some((w) => val(d, w, k) === v)),
  });
}

// 20 --------------------------------------------------------------------------------------------------------------------------------
{
  const stock = { 'AX-100': 14, 'AX-120': 3, 'BR-7': 0, 'BR-9': 41, 'CT-55': 8, 'DL-2': 120 }, codes = Object.keys(stock), typed = { 'BR-9': 'BR9' };
  task('Look up the stock of six parts', {
    ask: 'look up how many we have of AX-100, AX-120, BR-7, BR9, CT-55 and DL-2 in the stock page and enter the numbers in my Order sheet, next to the parts',
    start: 'sheet', state: { cells: [], q: '' },
    opens: (d, _hit, u) => ((d.s.q = decodeURIComponent(/part=([^&]*)/.exec(u)?.[1] || '')), 'stock'),
    screens: {
      sheet: (d) => ({ title: `Order.xlsx${d.s.dirty ? '' : ' - Saved'} - Excel`, exe: 'excel', id: 2, text: `Part\tIn stock\n${codes.map((c) => typed[c] || c).join('\n')}\n${d.s.cells.map((c) => `${c.at}: ${c.text}`).join('\n')}`, items: [button('Bold', () => {})], keys: { 'ctrl+s': (d2) => ((d2.s.saved = true), (d2.s.dirty = false), d2.show('sheet')) }, pastes: (d2, text) => (d2.act(`fill ${d2.cell}`, d2.s.cells.some((c) => c.at === d2.cell && c.text === text)), (d2.s.cells = [...d2.s.cells.filter((c) => c.at !== d2.cell), { at: d2.cell, text }]), (d2.s.dirty = true), d2.version++), types: (d2, text) => d2.now().pastes(d2, text) }),
      stock: (d) => ({ title: `Stock ${d.s.q}`, url: 'stock.example', text: page(d.s.q in stock ? `Part ${d.s.q}\nIn stock ${d.s.q}: ${stock[d.s.q]} pieces\nShelf ${d.s.q.length}` : `No part called ${d.s.q}\nDid you mean BR-9?`, 10), items: [field('Part number'), button('Look up', (d2) => ((d2.s.q = val(d2, 'stock', 'Part number')), d2.go('stock', 500)))] }),
    },
    signs: { stock: 'Shelf | No part called', sheet: 'Order.xlsx' }, ways: { sheet: 'focus Order' }, say: 'Looking up the stock.', facts: { nums: /In stock [A-Z]+-\d+: \d+/g },
    fixes: [{ once: true, words: true, when: (_v, r) => /No part called BR9/.test(r), steps: [{ do: 'open https://stock.example/?part=BR-9', to: 'stock', know: true }, { at: 'stock', do: 'read for In stock', know: true, gives: 'nums' }] }],
    route: [
      { stage: 'Look them up' }, ...codes.flatMap((c, i) => [{ do: `open https://stock.example/?part=${typed[c] || c}`, to: 'stock', know: true }, { at: 'stock', do: 'read for In stock | No part called', know: true, ...(i % 3 === 2 ? { gives: 'nums' } : {}) }]),
      { at: 'stock', know: true, needs: 'nums', do: (f) => f.nums && `note ${[...new Set(f.nums.map((m) => m[0]))].join('; ')}` }, { stage: 'Enter them' }, { do: 'focus Order', to: 'sheet', know: true },
      { at: 'sheet', know: true, needs: 'nums', do: (f) => { const got = Object.fromEntries((f.nums || []).map((m) => m[0].slice(9).split(': '))); return codes.every((c) => c in got) && `fill B2 ${codes.map((c) => got[c]).join('\\n')}`; }, ok: (v) => v.s.cells.some((c) => c.at === 'B2') }, { at: 'sheet', do: 'key ctrl+s', know: true, ok: (v) => !!v.s.saved },
    ],
    done: 'The six numbers are in your sheet. BR-7 is out of stock.',
    good: (d) => d.s.saved && d.s.cells.some((c) => c.at === 'B2' && c.text.trim().split(/\r?\n/).join() === Object.values(stock).join()),
  });
}
