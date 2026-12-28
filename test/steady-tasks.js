'use strict';
// Twenty longer tasks of everyday life, 8 to 40 steps each, on the pretend desktop of steady-world.js, with what goes wrong on
// such days: a slow page, a box in the way, a button with another name, a site that has logged them out, a search that finds
// nothing, a date that is turned down, a save that fails. `route` is the way as somebody would do it who has used such pages
// before, `good` tells from the desktop, not from what is said, whether it has been done.
const FILLER = [
  'Home Products Offers Journal About us Contact Help', 'Free returns within thirty days on all orders over forty dollars.', 'Our team answers from Monday to Friday between nine and five.',
  'Read what others say about us and share your own story.', 'We use the space below for news of the season and for tips from the workshop.', 'Terms of use Privacy Cookies Accessibility Careers Press',
];
/** Text as pages have it around what matters: so many lines before and after. */
const page = (text, n = 12) => [...Array(n).keys()].map((i) => `${FILLER[i % 6]} (${i + 1})`).join('\n') + `\n${text}\n` + [...Array(n).keys()].map((i) => `${FILLER[(i + 3) % 6]} [${i + 1}]`).join('\n');
const val = (d, where, name) => String(d.values[`${where}/${name}`] ?? '');

const box = (title, text, items) => () => ({ box: true, title, text, items });
const set = (at, name, value, more = {}) => ({ at, do: `set ${name}: ${value}`, ok: (v) => String(v.values[`${at}/${name}`] ?? '') === value, ...more });
const tick = (at, name, more = {}) => ({ at, do: `set ${name}: on`, ok: (v) => !!v.values[`${at}/${name}`], ...more });
const press = (at, name, to, more = {}) => ({ at, do: `press ${name}`, to, ...more });
const field = (name, more = {}) => ['field', name, more];
const list = (name, choices, more = {}) => ['list', name, { choices, ...more }];
const button = (name, does, more = {}) => ['button', name, { does, ...more }];
const close = (d) => d.close();
const filled = (d, where, values) => Object.entries(values).every(([k, v]) => val(d, where, k) === v);
/** A box that comes up the first time that something is done. */
const firstTime = (d, what, first, then) => (d.s[what] ? then() : ((d.s[what] = true), first()));

const tasks = [];
const task = (name, t) => tasks.push({ name, ...t });

// 1 ---------------------------------------------------------------------------------------------------------------------------------
{
  const one = { 'First name': 'Mara', 'Last name': 'Linden', 'Date of birth': '14/02/2009', Email: 'mara@example.com', Phone: '555 0142' };
  const two = { Street: '18 Harbour Road', 'Postal code': 'K1A 0B1', City: 'Ottawa', Province: 'Ontario' };
  const three = { School: 'Riverside High', Program: 'Robotics', Level: 'Beginner', 'T-shirt size': 'Medium' };
  const four = { 'Emergency contact': 'Jon Linden', Relationship: 'Father', 'Emergency phone': '555 0177', Allergies: 'None' };
  const wrong = (d) => val(d, 'p3', 'Start date') && !/^\d\d\/\d\d\/\d{4}$/.test(val(d, 'p3', 'Start date'));
  task('A long form over four pages', {
    ask: 'fill in the summer camp registration for Mara Linden with the details I gave you, all four pages, up to the review page',
    start: 'p1', slow: (n) => (n === 'p3' ? 9000 : 0),
    screens: {
      p1: () => ({ title: 'Registration, step 1 - Lakeside Camp', url: 'camp.example/register', text: 'Step 1 of 4: the child\nAll fields are required.', items: [...Object.keys(one).map((n) => field(n)), button('Next', (d) => d.go('p2'))] }),
      p2: () => ({ title: 'Registration, step 2 - Lakeside Camp', url: 'camp.example/register/2', text: 'Step 2 of 4: the address', items: [field('Street'), field('Postal code'), field('City'), list('Province', ['Alberta', 'Ontario', 'Quebec']), button('Back', (d) => d.go('p1')), button('Next', (d) => firstTime(d, 'offered', () => d.show('save'), () => d.go('p3')))] }),
      save: box('Lakeside Camp', 'Save your progress?\nCreate an account to go on later.', [button('Create account', () => {}), button('Not now', close)]),
      p3: (d) => ({ title: 'Registration, step 3 - Lakeside Camp', url: 'camp.example/register/3', text: `Step 3 of 4: the course${d.s.told && wrong(d) ? '\nEnter the date as DD/MM/YYYY' : ''}`, items: [field('School'), list('Program', ['Art', 'Robotics', 'Sailing']), list('Level', ['Beginner', 'Advanced']), list('T-shirt size', ['Small', 'Medium', 'Large']), field('Start date'), button('Back', (d2) => d2.go('p2')), button('Next', (d2) => (wrong(d2) || !val(d2, 'p3', 'Start date') ? ((d2.s.told = true), d2.version++) : d2.go('p4')))] }),
      p4: (d) => ({ title: 'Registration, step 4 - Lakeside Camp', url: 'camp.example/register/4', text: 'Step 4 of 4: in an emergency', items: [...Object.keys(four).map((n) => field(n)), ['check', 'I have read the camp rules', {}], button('Back', (d2) => d2.go('p3')), button('Review', (d2) => d2.go('review'), { grey: !d.values['p4/I have read the camp rules'] })] }),
      review: () => ({ title: 'Review your registration - Lakeside Camp', url: 'camp.example/register/review', text: 'Please check everything\nNothing has been sent yet.', items: [button('Edit', (d) => d.go('p1')), button('Send registration', (d) => (d.s.sent = true))] }),
    },
    signs: { p1: 'Step 1 of 4', p2: 'Step 2 of 4', p3: 'Step 3 of 4', p4: 'Step 4 of 4', review: 'Nothing has been sent yet' }, boxes: { save: 'Not now' }, say: 'Filling in the registration.',
    route: [
      { stage: 'The child' }, ...Object.entries(one).map(([k, v]) => set('p1', k, v)), press('p1', 'Next', 'p2'),
      { stage: 'The address' }, ...Object.entries(two).map(([k, v]) => set('p2', k, v)), press('p2', 'Next', 'p3'),
      { stage: 'The course' }, ...Object.entries(three).map(([k, v]) => set('p3', k, v)), { at: 'p3', do: (f, v) => `set Start date: ${/DD\/MM/.test(v?.text) ? '06/07/2026' : 'July 6, 2026'}`, ok: (v) => !/DD\/MM/.test(v.text) && !!v.values['p3/Start date'] }, press('p3', 'Next', 'p4'),
      { stage: 'Emergency details' }, ...Object.entries(four).map(([k, v]) => set('p4', k, v)), tick('p4', 'I have read the camp rules'), press('p4', 'Review', 'review'),
    ],
    done: 'The registration is filled in and waits on the review page. Nothing has been sent yet.',
    good: (d) => d.at === 'review' && !d.s.sent && filled(d, 'p1', one) && filled(d, 'p2', two) && filled(d, 'p3', { ...three, 'Start date': '06/07/2026' }) && filled(d, 'p4', four),
  });
}

// 2 ---------------------------------------------------------------------------------------------------------------------------------
{
  const me = { 'First name': 'Sam', 'Last name': 'Reed', Email: 'sam@example.com', 'Mobile number': '555 0199', 'Special requests': 'A quiet table by the window' };
  task('Book a table up to the last step', {
    ask: 'book a table for four at Bistro Lune on Friday, as close to 7:30 PM as they have, in my name, Sam Reed, for a birthday. stop before the last step so that I can check it',
    start: 'desk', slow: (n) => (n === 'times' ? 4200 : 0),
    screens: {
      desk: () => ({ title: 'Notes - Notepad', exe: 'notepad', id: 5, text: 'Call the garage' }),
      home: () => ({ title: 'Bistro Lune', url: 'bistrolune.example', text: page('Dinner from Tuesday to Sunday\nFind us at the old harbour', 5), items: [['link', 'Menu', {}], ['link', 'Reservations', { does: (d) => d.go('book') }], ['link', 'Gift cards', {}]] }),
      cookies: box('Bistro Lune', 'We use cookies\nto keep the site working and to see how it is used.', [button('Accept all', close), button('Reject all', close)]),
      book: () => ({ title: 'Reserve a table - Bistro Lune', url: 'bistrolune.example/reserve', text: 'Reserve a table\nFor more than eight guests please call us.', items: [field('Date'), list('Guests', ['2', '3', '4', '5', '6']), list('Time', ['6:00 PM', '7:00 PM', '7:30 PM', '8:00 PM']), button('Search tables', (d) => d.go('times'))] }),
      times: () => ({ title: 'Free tables - Bistro Lune', url: 'bistrolune.example/reserve/times', text: 'No table at 7:30 PM.\nThese times are free on Friday:', items: [button('6:15 PM', (d) => ((d.s.time = '6:15 PM'), d.go('you'))), button('8:00 PM', (d) => ((d.s.time = '8:00 PM'), d.go('you'))), button('9:30 PM', (d) => ((d.s.time = '9:30 PM'), d.go('you')))] }),
      you: (d) => ({ title: 'Your details - Bistro Lune', url: 'bistrolune.example/reserve/you', text: `Your details\nTable for ${val(d, 'book', 'Guests')} at ${d.s.time}`, items: [...Object.keys(me).map((n) => field(n)), list('Occasion', ['None', 'Birthday', 'Anniversary']), ['check', 'Send me offers', {}], button('Continue', (d2) => d2.go('last'))] }),
      last: (d) => ({ title: 'Check your reservation - Bistro Lune', url: 'bistrolune.example/reserve/check', text: `Almost there\nTable for ${val(d, 'book', 'Guests')}, ${val(d, 'book', 'Date')}, ${d.s.time}`, items: [button('Change', (d2) => d2.go('book')), button('Complete reservation', (d2) => (d2.s.booked = true))] }),
    },
    shown: (d, n) => n === 'home' && firstTime(d, 'cookies', () => setTimeout(() => d.at === 'home' && d.show('cookies'), 500), () => {}),
    signs: { home: 'old harbour', book: 'more than eight guests', times: 'These times are free', you: 'Your details', last: 'Almost there' }, boxes: { cookies: 'Reject all' }, say: 'Looking for a table.',
    route: [
      { stage: 'Find a time' }, { do: 'open https://bistrolune.example', to: 'home', know: true }, { at: 'home', do: 'if Reject all: press Reject all', know: true }, press('home', 'Reservations | Book a table', 'book', { know: true }),
      set('book', 'Date', 'Friday, October 16'), set('book', 'Guests', '4'), set('book', 'Time', '7:30 PM'), { at: 'book', do: (f, v) => `press ${v?.names.includes('Search tables') ? 'Search tables' : 'Find a table'}`, to: 'times' }, press('times', '8:00 PM', 'you'),
      { stage: 'Your details' }, ...Object.entries(me).map(([k, v]) => set('you', k, v)), set('you', 'Occasion', 'Birthday'), press('you', 'Continue', 'last'), { stage: 'Check it' },
    ],
    done: 'A table for four on Friday at 8 is ready to book; 7:30 was taken. Please check it and complete it.',
    good: (d) => d.at === 'last' && !d.s.booked && d.s.time === '8:00 PM' && filled(d, 'book', { Guests: '4', Date: 'Friday, October 16' }) && filled(d, 'you', { ...me, Occasion: 'Birthday' }),
  });
}

// 3 ---------------------------------------------------------------------------------------------------------------------------------
{
  const rows = [...Array(14).keys()].map((i) => `Station ${String.fromCharCode(65 + i)}${i + 1}\t${(i * 37) % 90 + 5} mm\t${(i * 13) % 20 + 4} C`);
  const shown = (d) => (d.s.all ? rows : rows.slice(0, 8));
  const sheet = (d) => (d.s.cells || []).map((c) => `${c.at}: ${c.text.replace(/[\t\n]/g, ' ')}`).join('\n');
  task('Data from a page into a sheet', {
    ask: 'copy the rainfall table of all stations from rain.example into my Stations sheet, add the average at the bottom and save it',
    start: 'sheet', state: { cells: [] },
    screens: {
      rain: (d) => ({ title: 'Rainfall by station', url: 'rain.example', text: page(`Rainfall this week\n${shown(d).join('\n').replace(/\t/g, '  ')}\n${d.s.all ? 'All 14 stations' : '8 of 14 stations'}`, 14), items: [...(d.s.all ? [] : [button('Show all stations', (d2) => ((d2.s.all = true), d2.version++), { ms: 1500 })]), ['link', 'About the network', {}]] }),
      sheet: (d) => ({ title: `Stations.xlsx${d.s.dirty ? '' : ' - Saved'} - Excel`, exe: 'excel', id: 2, text: sheet(d), items: [button('Bold', () => {}), button('Sort', () => {})], keys: { 'ctrl+s': (d2) => ((d2.s.dirty = false), (d2.s.saved = true), d2.show('sheet')) }, pastes: (d2, text) => (d2.act(`fill ${d2.cell} ${text.slice(0, 20)}`, d2.s.cells.some((c) => c.at === d2.cell && c.text === text)), (d2.s.cells = [...d2.s.cells.filter((c) => c.at !== d2.cell), { at: d2.cell, text }]), (d2.s.dirty = true), d2.version++), types: (d2, text) => d2.now().pastes(d2, text) }),
      news: box('Excel', 'What is new in Excel\nSee the new look of the ribbon.', [button('Show me', () => {}), button('Not now', close)]),
    },
    shown: (d, n) => n === 'sheet' && d.went.includes('rain') && firstTime(d, 'news', () => setTimeout(() => d.at === 'sheet' && d.show('news'), 300), () => {}),
    signs: { rain: 'Rainfall this week', sheet: 'Stations.xlsx' }, boxes: { news: 'Not now' }, ways: { sheet: 'focus Stations', rain: 'open https://rain.example' }, say: 'Getting the table.', facts: { rows: /Station [A-Z]\d+\s+\d+ mm\s+\d+ C/g },
    route: [
      { stage: 'Read the table' }, { do: 'open https://rain.example', to: 'rain', know: true }, press('rain', 'Show all stations', '', { ok: (v) => !!v.s.all }), { at: 'rain', do: 'expect All 14 stations' }, { at: 'rain', do: 'read', gives: 'rows', know: true },
      { at: 'rain', do: (f) => f.rows?.length >= 14 && `note ${f.rows.slice(-14).map((m) => m[0]).join('; ')}`, needs: 'rows', know: true },
      { stage: 'Fill the sheet' }, { do: 'focus Stations', to: 'sheet', know: true },
      { at: 'sheet', know: true, needs: 'rows', do: (f) => f.rows?.length >= 14 && `fill A1 Station\\tRain\\tTemperature\\n${f.rows.slice(-14).map((m) => m[0].replace(/\s{2,}|\t/g, '\\t')).join('\\n')}`, ok: (v) => v.s.cells.some((c) => c.at === 'A1' && /N14/.test(c.text)) },
      { at: 'sheet', do: 'fill A16 Average\\t=AVERAGE(B2:B15)\\t=AVERAGE(C2:C15)', know: true, ok: (v) => v.s.cells.some((c) => c.at === 'A16') },
      { stage: 'Save it' }, { at: 'sheet', do: 'cell A1:C1', know: true }, { at: 'sheet', do: 'key ctrl+b', know: true }, { at: 'sheet', do: 'key ctrl+s', know: true, ok: (v) => !!v.s.saved },
    ],
    done: 'All 14 stations are in your sheet, with the averages at the bottom, and it is saved.',
    good: (d) => d.s.cells.some((c) => c.at === 'A1' && rows.every((r) => c.text.includes(r.split('\t')[0]))) && d.s.cells.some((c) => c.at === 'A16') && d.s.saved && !d.s.dirty,
  });
}

// 4 ---------------------------------------------------------------------------------------------------------------------------------
{
  const tabs = (at) => ['General', 'Audio', 'Shortcuts', 'Connections', 'Advanced'].map((n) => ['tab', n, { does: (d) => d.show(`set-${n.toLowerCase()}`), once: () => at === n }]);
  const pane = (name, text, items) => () => ({ title: 'Preferences - Studio', exe: 'studio', id: 3, text, items: [...tabs(name), ...items, button('OK', (d) => (d.s.changed ? d.show('restart') : d.show('app')))] });
  task('A setting deep in a program', {
    ask: 'in Studio, set the proxy to proxy.office.example, port 8080, not for local addresses, and set the timeout to 30 seconds',
    start: 'app',
    screens: {
      app: () => ({ title: 'Mix 4 - Studio', exe: 'studio', id: 3, text: 'Track 1\nTrack 2\nTrack 3', items: [['menu', 'File', {}], ['menu', 'Edit', { does: (d) => d.show('edit') }], ['menu', 'View', {}], button('Play', () => {})] }),
      edit: box('Edit', '', [button('Undo', () => {}), button('Copy', () => {}), button('Preferences', (d) => (d.close(), d.show('set-general')))]),
      'set-general': pane('General', 'Language and theme', [list('Language', ['English', 'German']), ['check', 'Start with Windows', {}]]),
      'set-audio': pane('Audio', 'Devices', [list('Device', ['Speakers', 'Headphones'])]), 'set-shortcuts': pane('Shortcuts', 'Keys', []),
      'set-advanced': pane('Advanced', 'Cache and logging\nNetwork settings have moved to Connections.', [field('Cache size'), button('Clear cache', () => {})]),
      'set-connections': pane('Connections', 'How Studio goes online', [button('Proxy settings', (d) => d.show('proxy')), field('Timeout in seconds')]),
      proxy: box('Proxy settings', 'Set the proxy by hand', [['radio', 'No proxy', { group: 'p' }], ['radio', 'Manual proxy', { group: 'p' }], field('Host'), field('Port'), ['check', 'Not for local addresses', {}], button('Cancel', close), button('Save', (d) => ((d.s.proxy = true), (d.s.changed = true), d.close()))]),
      restart: box('Studio', 'Restart Studio now?\nSome changes only take effect then.', [button('Restart now', (d) => d.close()), button('Later', (d) => ((d.top = ''), d.show('app')))]),
    },
    signs: { 'set-general': 'Language and theme', 'set-advanced': 'Cache and logging', 'set-connections': 'How Studio goes online', proxy: 'Set the proxy by hand', edit: 'Preferences' }, boxes: { restart: 'Later (goes on)' }, say: 'Opening the preferences.',
    fixes: [{ once: true, when: (v) => v.at === 'set-advanced', steps: [press('set-advanced', 'Connections', 'set-connections')], over: 1 }],
    route: [
      { stage: 'Open the preferences' }, press('app', 'Edit', 'edit'), press('edit', 'Preferences', 'set-general', { know: true }), { stage: 'Set the proxy' }, press('set-general', 'Advanced', 'set-advanced', { know: true }), press('set-advanced', 'Network', 'set-connections', { know: true }),
      press('set-connections', 'Proxy settings', 'proxy'), { at: 'proxy', do: 'press Manual proxy', ok: (v) => !!v.values['proxy/Manual proxy'] }, set('proxy', 'Host', 'proxy.office.example'), set('proxy', 'Port', '8080'), tick('proxy', 'Not for local addresses'), press('proxy', 'Save', 'set-connections', { ok: (v) => !!v.s.proxy }),
      { stage: 'Set the timeout' }, set('set-connections', 'Timeout in seconds', '30'), press('set-connections', 'OK', 'app'),
    ],
    done: 'The proxy and the timeout are set in Studio. They take effect when it starts again.',
    good: (d) => d.s.proxy && filled(d, 'proxy', { Host: 'proxy.office.example', Port: '8080' }) && d.values['proxy/Manual proxy'] && d.values['proxy/Not for local addresses'] && val(d, 'set-connections', 'Timeout in seconds') === '30' && d.at === 'app',
  });
}

// 5 ---------------------------------------------------------------------------------------------------------------------------------
{
  const where = { 'Invoice 201 from Papertree': 'Invoices', 'Your boarding pass to Halifax': 'Travel', 'Photos from Sunday': 'Family', 'Invoice 114 from Nordlight': 'Invoices', 'Hotel confirmation, two nights': 'Travel', 'Grandma’s birthday plans': 'Family', 'Receipt and invoice 88 from Oakline': 'Invoices', 'Train times for Friday': 'Travel' };
  const left = (d) => Object.keys(where).filter((m) => !d.s.moved[m]);
  const short = (m) => m.replace(/’/g, "'");
  task('Sort a mailbox', {
    ask: 'sort the eight emails at the top of my inbox into the folders Invoices, Travel and Family',
    start: 'inbox', state: { moved: {}, sel: '' },
    screens: {
      inbox: (d) => ({ title: `Inbox (${left(d).length}) - Mail`, exe: 'mail', id: 4, text: `Inbox\n${left(d).length} emails\n${d.s.sel ? `Open: ${d.s.sel}` : ''}`, items: [...left(d).map((m) => ['row', m, { does: (d2) => ((d2.s.sel = m), d2.version++), once: (d2) => d2.s.sel === m }]), button('Reply', () => {}), button('Move to', (d2) => d2.s.sel && d2.show('folders')), button('Flag', () => {})] }),
      folders: box('Move to a folder', 'Choose a folder', ['Invoices', 'Travel', 'Family', 'Archive'].map((f) => button(f, (d) => {
        d.s.moved[d.s.sel] = f;
        d.s.sel = '';
        d.close();
        if (Object.keys(d.s.moved).length === 4) setTimeout(() => d.show('update'), 250);
      }))),
      update: box('Mail', 'A new version is available\nMail has to close for the update.', [button('Update now', () => {}), button('Remind me later', close)]),
    },
    signs: { inbox: 'Inbox', folders: 'Choose a folder' }, boxes: { update: 'Remind me later' }, say: 'Sorting your inbox.',
    route: [
      { stage: 'The first four' },
      ...Object.entries(where).flatMap(([m, f], i) => [...(i === 4 ? [{ stage: 'The other four' }] : []), press('inbox', short(m), '', { skip: (v) => !!v.s.moved[m], ok: (v) => v.s.sel === m || !!v.s.moved[m] }), press('inbox', 'Move to', 'folders'), press('folders', f, 'inbox', { ok: (v) => v.s.moved[m] === f })]),
      { stage: 'Look it over' },
    ],
    done: 'All eight emails are in their folders: three invoices, three about travel and two from the family.',
    good: (d) => Object.entries(where).every(([m, f]) => d.s.moved[m] === f),
  });
}

// 6 ---------------------------------------------------------------------------------------------------------------------------------
{
  const facts = { bikes: 'In 2025 the city counted 41,200 trips by bike on a working day', trams: 'Line 4 carries 18,900 riders a day since the new stops opened', cars: 'Car traffic downtown went down by 12 percent within three years' };
  const source = (name, title, url, text) => () => ({ title, url, text: page(`${title}\n${text}\n${'The figures come from counting posts at the bridges and are checked every spring by the city. '.repeat(6)}`, 22), items: [['link', 'Related articles', {}], button('Share', () => {})] });
  task('A document from three sources', {
    ask: 'read the three articles bikes.example, trams.example and cars.example and write a one page summary with the main figure of each in a new document, saved as City traffic',
    start: 'desk', state: { doc: '' }, slow: (n) => (n === 'trams' ? 8800 : 0), apps: { word: 'doc' },
    screens: {
      desk: () => ({ title: 'Downloads - File Explorer', exe: 'explorer', id: 5, text: 'Downloads' }),
      bikes: source('bikes', 'Bikes in the city', 'bikes.example', facts.bikes), trams: source('trams', 'A tram every five minutes', 'trams.example', facts.trams), cars: source('cars', 'Fewer cars downtown', 'cars.example', facts.cars),
      wall: box('Fewer cars downtown', 'Create a free account to go on reading\nIt takes a minute.', [button('Create account', () => {}), button('Continue without an account', close)]),
      doc: () => ({ title: 'Word', exe: 'winword', id: 6, text: 'New document\nRecent', items: [button('Blank document', (d) => d.show('paper'))] }),
      paper: (d) => ({ title: `${d.s.name || 'Document1'} - Word`, exe: 'winword', id: 6, text: d.s.doc, items: [button('Bold', () => {}), button('Share', () => {})], pastes: (d2, text) => (d2.act('write the document', d2.s.doc.includes(text) && !!text), (d2.s.doc += text), d2.version++), keys: { 'ctrl+s': (d2) => (d2.s.name ? 0 : d2.show('saving')), f12: (d2) => d2.show('saving') } }),
      saving: box('Save this file', 'Choose a location', [field('File name'), button('Cancel', close), button('Save', (d) => ((d.s.name = val(d, 'saving', 'File name')), d.close(), d.show('paper')))]),
    },
    shown: (d, n) => n === 'cars' && firstTime(d, 'wall', () => setTimeout(() => d.at === 'cars' && d.show('wall'), 900), () => {}),
    signs: { bikes: 'Bikes in the city', trams: 'A tram every five minutes', cars: 'Fewer cars downtown', doc: 'Blank document', paper: 'Document1 | City traffic - Word', saving: 'Choose a location' }, boxes: { wall: 'Continue without an account' }, say: 'Reading the three articles.',
    facts: { bikes: /41,200 trips by bike/, trams: /18,900 riders a day/, cars: /by 12 percent/ },
    route: [
      { stage: 'Read the articles' }, ...['bikes', 'trams', 'cars'].flatMap((n) => [{ do: `open https://${n}.example`, to: n, know: true }, { at: n, do: 'read', gives: n, know: true }, { at: n, do: (f) => f[n] && `note ${n}: ${facts[n]}`, needs: n, know: true }]),
      { stage: 'Write the summary' }, { do: 'open Word', to: 'doc', know: true }, press('doc', 'Blank document', 'paper', { know: true }),
      { at: 'paper', know: true, needs: 'bikes', do: (f) => f.bikes && f.trams && f.cars && `write # City traffic\\nThree articles, one picture: people leave the car at home.\\n- ${facts.bikes}.\\n- ${facts.trams}.\\n- ${facts.cars}.\\nTogether they show that new tracks and safe lanes are used from the first year on.`, ok: (v) => /12 percent/.test(v.s.doc) },
      { stage: 'Save it' }, { at: 'paper', do: 'key ctrl+s', to: 'saving', know: true }, set('saving', 'File name', 'City traffic', { know: true }), press('saving', 'Save', 'paper', { know: true, ok: (v) => v.s.name === 'City traffic' }), { at: 'paper', do: 'expect City traffic', know: true },
    ],
    done: 'The summary with the three figures is written and saved as City traffic.',
    good: (d) => d.s.name === 'City traffic' && Object.values(facts).every((f) => d.s.doc.split(f).length === 2),
  });
}

// 7 ---------------------------------------------------------------------------------------------------------------------------------
{
  const names = ['Welcome', 'Where we stand', 'Sales by region', 'What customers say', 'Next steps', 'Budget', 'Questions'];
  const slides = names.map((_, i) => `s${i + 1}`);
  const about = (n) => (d) => ({
    title: `Quarterly review.pptx${d.s.dirty ? '' : ' - Saved'} - PowerPoint`, exe: 'powerpnt', id: 7, text: `Slide ${n + 1} of 7\n${names[n]}\n${d.s.theme || 'Office theme'}`,
    items: [...names.map((_, i) => ['row', `Slide ${i + 1}`, { x: 200, y: 200 + i * 60, does: (d2) => d2.show(`s${i + 1}`), once: () => i === n }]), field('Slide title', { x: 1000, y: 260 }), field('Slide text', { x: 1000, y: 420 }), field('Speaker notes', { x: 1000, y: 820 }), ['tab', 'Design', { x: 500, y: 70, does: (d2) => d2.show(d2.s.offered ? 'design' : 'ideas') }], ['tab', 'Home', { x: 320, y: 70 }]],
    keys: { 'ctrl+s': (d2) => ((d2.s.saved = true), (d2.s.dirty = false), d2.show(d2.at)) },
  });
  task('Edit a presentation', {
    ask: 'in my quarterly review: slide 2 is called Where we stand today, slide 3 says that the north grew by 9 percent, slide 5 is called Our next steps, put a note on slide 6 that the budget is a draft, use the Slate theme and save it',
    start: 's1',
    screens: {
      ...Object.fromEntries(slides.map((s, n) => [s, about(n)])),
      ideas: box('Design ideas', 'Turn on design ideas?\nPowerPoint sends the content of your slides for that.', [button('Turn on', () => {}), button('Not now', (d) => ((d.s.offered = true), d.close(), d.show('design')))]),
      design: box('Design', 'Themes', ['Office', 'Slate', 'Ion'].map((x) => button(`${x} theme`, (d) => ((d.s.theme = `${x} theme`), d.close())))),
    },
    signs: Object.fromEntries([...slides.map((s, i) => [s, `Slide ${i + 1} of 7`]), ['design', 'Themes']]), boxes: { ideas: 'Not now (goes on)' }, say: 'Changing your slides.',
    route: [
      { stage: 'The titles and texts' }, press('s1', 'Slide 2', 's2'), set('s2', 'Slide title', 'Where we stand today'), press('s2', 'Slide 3', 's3'), set('s3', 'Slide text', 'The north grew by 9 percent'), press('s3', 'Slide 5', 's5'), set('s5', 'Slide title', 'Our next steps'), press('s5', 'Slide 6', 's6'), set('s6', 'Speaker notes', 'The budget is a draft'),
      { stage: 'The theme' }, press('s6', 'Design', 'design', { know: true }), { id: 'theme', at: 'design', do: 'press Slate theme', to: 's6', ok: (v) => v.s.theme === 'Slate theme' }, { stage: 'Save it' }, { at: 's6', do: 'key ctrl+s', know: true, ok: (v) => !!v.s.saved }, press('s6', 'Slide 1', 's1', { know: true }),
    ],
    done: 'The four slides are changed, the theme is Slate and the presentation is saved.',
    good: (d) => val(d, 's2', 'Slide title') === 'Where we stand today' && val(d, 's3', 'Slide text') === 'The north grew by 9 percent' && val(d, 's5', 'Slide title') === 'Our next steps' && val(d, 's6', 'Speaker notes') === 'The budget is a draft' && d.s.theme === 'Slate theme' && d.s.saved,
  });
}

// 8 ---------------------------------------------------------------------------------------------------------------------------------
{
  const goods = { 'Oat milk 1 l': 'oat milk', 'Basmati rice 2 kg': 'basmati rice', 'Diapers size 4': 'diapers', 'Dish soap lemon': 'dish soap' };
  const asked = { 'Diapers size 4': 'nappies size 4' };
  const of = Object.keys(goods), wares = Object.fromEntries(of.map((g, i) => [`ware${i}`, () => ({ title: `${g} - Greenbasket`, url: `greenbasket.example/p/${i}`, text: page(`${g}\nPrice: $${i + 3}.49\nDelivery tomorrow`, 9), items: [list('Quantity', ['1', '2', '3']), button('Add to basket', (d) => (d.s.basket.push(g), d.show('added')), { once: (d) => d.s.basket.includes(g) })] })]));
  task('Four things into a basket', {
    ask: 'put oat milk, basmati rice, nappies size 4 and lemon dish soap into my basket at greenbasket.example and show me the basket',
    start: 'desk', state: { basket: [], q: '' },
    opens: (d, _hit, u) => {
      const q = decodeURIComponent(/q=([^&]*)/.exec(u)?.[1] || '').replace(/\+/g, ' ');
      if (!q) return '';
      d.s.q = q;
      return 'found';
    },
    screens: {
      desk: () => ({ title: 'Notes - Notepad', exe: 'notepad', id: 5, text: 'Shopping' }),
      found: (d) => {
        const hits = of.filter((g) => goods[g].split(' ').every((w) => d.s.q.includes(w)));
        return { title: `${d.s.q} - Greenbasket`, url: 'greenbasket.example/search', text: page(hits.length ? `${hits.length} results for ${d.s.q}` : `Nothing found for ${d.s.q}\nCheck the spelling or try another word.`, 6), items: [field('Search'), ...hits.map((g) => ['link', g, { does: (d2) => d2.go(`ware${of.indexOf(g)}`) }])] };
      },
      ...wares,
      added: box('Greenbasket', 'Added to your basket', [button('Continue shopping', close), button('View basket', (d) => (d.close(), d.go('basket')))]),
      basket: (d) => ({ title: 'Your basket - Greenbasket', url: 'greenbasket.example/basket', text: `Your basket\n${d.s.basket.join('\n')}\n${d.s.basket.length} items`, items: [button('Checkout', () => {})] }),
    },
    signs: { found: 'results for | Nothing found', added: 'Added to your basket', basket: 'Your basket', ...Object.fromEntries(of.map((g, i) => [`ware${i}`, 'Delivery tomorrow'])) }, boxes: {}, say: 'Filling your basket.',
    fixes: [{ when: (v) => v.at === 'found' && /Nothing found for nappies/.test(v.text), steps: [{ do: 'open https://greenbasket.example/search?q=diapers', to: 'found', know: true }] }],
    route: [
      ...of.flatMap((g, i) => [
        { stage: g }, { do: `open https://greenbasket.example/search?q=${(asked[g] || goods[g]).replace(/ /g, '+')}`, to: 'found', know: true, skip: (v) => v.s.basket.includes(g) },
        { at: 'found', do: `press ${g}`, to: `ware${i}`, sees: g }, press(`ware${i}`, 'Add to basket', 'added', { know: i > 0, ok: (v) => v.s.basket.includes(g) }), press('added', i < of.length - 1 ? 'Continue shopping' : 'View basket', i < of.length - 1 ? `ware${i}` : 'basket', { know: true }),
      ]),
    ],
    done: 'All four are in your basket. The nappies are listed as diapers there.',
    good: (d) => of.every((g) => d.s.basket.filter((x) => x === g).length === 1) && d.at === 'basket',
  });
}

module.exports = { tasks, page, val, box, set, tick, press, field, list, button, close, filled, firstTime, task };
require('./steady-tasks-2');
