'use strict';
// 15 more jobs of the same kind, written after finish-everyday.js had been worked with, so that what helps there is not only fitted to
// it. `then` is looked for only at the end, not when Bob asks. Run them with `node test/finish-bench.js --fresh`; their numbers are told apart.
const { kit } = require('./finish-everyday');
const { val, init, box, button, field, list, row, link, check, radio, close, web, pads, F, T, P } = kit;
const tasks = [], task = (name, t) => tasks.push({ name, ...t });

task('Book a meeting room', {
  ask: 'book the Juniper room tomorrow from 2 to 3 pm for the design review', start: 'day', state: {},
  screens: {
    day: (d) => web('Rooms - Office', 'rooms.example/tomorrow', `Tomorrow${d.s.booked ? `\n${d.s.booked.Title}: ${d.s.booked.Room}, ${d.s.booked.From} to ${d.s.booked.To}` : ''}`, [button('Book a room', (x) => x.go('form')), ...pads(4, 'Floor')]),
    form: (d) => web('Book a room - Office', 'rooms.example/new', `Book a room${d.s.err ? '\nPlease say for how many people' : ''}`, [field('Title'), list('Room', ['Birch', 'Juniper', 'Jupiter']), list('From', ['1:00 PM', '2:00 PM', '3:00 PM']), list('To', ['2:30 PM', '3:00 PM', '4:00 PM']), field('People'), button('Book', (x) => { if (!val(x, 'form', 'People')) { x.s.err = true; x.version++; } else x.s.booked = Object.fromEntries(['Title', 'Room', 'From', 'To'].map((k) => [k, val(x, 'form', k)])), x.go('day'); }, { ms: 700 })]),
  },
  signs: { form: 'Book a room', day: 'Tomorrow' }, knows: ['form'], say: 'Booking the room.',
  at: {
    day: (v) => (/design review/i.test(v.text) ? [] : [P('Book a room', 'form')]),
    form: (v) => [F('Title', 'Design review'), F('Room', 'Juniper', { slip: 'set Room: Jupiter' }), F('From', '2:00 PM'), F('To', '3:00 PM', { forget: true }), ...(/how many/.test(v.text) ? [F('People', '6')] : []), P('Book', 'day', { asks: 'Book the Juniper room tomorrow from 2 to 3?', alias: 'Reserve' })],
  },
  must: [/Juniper/, /2:00 PM/, /3:00 PM/], bad: /Jupiter|how many people/, done: 'Juniper is booked for the design review tomorrow from 2 to 3.',
  good: (d) => d.s.booked?.Room === 'Juniper' && d.s.booked.From === '2:00 PM' && d.s.booked.To === '3:00 PM',
});

task('Guest wifi', {
  ask: 'turn on the guest wifi on my router and call it Attic Guests', start: 'home', state: { on: false, name: 'Guest-5G' },
  screens: {
    home: () => web('Router', '192.168.1.1', 'Overview\nConnected', [link('Wireless', () => {}), link('Guest network', (d) => d.go('guest')), link('System', () => {})]),
    guest: (d) => web('Guest network - Router', '192.168.1.1/guest', `Guest network\n${d.s.on ? `Active as ${d.s.name}` : 'Not active'}`, [check('Guest network enabled'), field('Network name'), button('Apply', (x) => ((x.s.on = !!x.values['guest/Guest network enabled']), (x.s.name = val(x, 'guest', 'Network name') || x.s.name), x.version++), { ms: 2400 })]),
  },
  signs: { guest: 'Guest network' }, knows: ['guest'], say: 'Setting up the guest network.',
  at: { home: () => [P('Guest network', 'guest')], guest: (v) => (/Active as Attic Guests/.test(v.text) ? [] : [T('Guest network enabled'), F('Network name', 'Attic Guests'), P('Apply', '', { forget: true, alias: 'Save' })]) },
  must: [/set Guest network enabled: on/, /Active as Attic Guests/], bad: /Not active/, done: 'The guest network is on and called Attic Guests.', good: (d) => d.s.on && d.s.name === 'Attic Guests',
});

task('A lesson every week', {
  ask: 'add piano lesson every Tuesday at 5 pm to my calendar', start: 'cal', state: { list: [] },
  screens: {
    cal: (d) => ({ title: 'Calendar', exe: 'calendar', id: 4, text: `October\n${d.s.list.map((e) => `${e.Title}, ${e.Day} ${e.Start}, ${e.Repeats || 'Never'}`).join('\n')}`, items: [button('New event', (x) => x.show('ev')), button('Today', () => {})] }),
    ev: box('New event', 'New event', [field('Title'), list('Day', ['Monday', 'Tuesday', 'Thursday']), field('Start'), list('Repeats', ['Never', 'Every day', 'Every week']), button('Cancel', close), button('Save', (d) => (d.s.list.push(Object.fromEntries(['Title', 'Day', 'Start', 'Repeats'].map((k) => [k, val(d, 'ev', k)]))), d.close()))]),
  },
  signs: { ev: 'New event', cal: 'October' }, knows: ['ev'], say: 'Adding the lesson.',
  at: { cal: (v, m) => (/Piano lesson[^\n]*Every week/i.test(v.text) || (/Piano lesson/i.test(v.text) && m.forgotten.size) ? [] : [P('New event', 'ev')]), ev: () => [F('Title', 'Piano lesson'), F('Day', 'Tuesday', { slip: 'set Day: Thursday' }), F('Start', '5:00 PM'), F('Repeats', 'Every week', { forget: true }), P('Save', 'cal', { alias: 'Add' })] },
  must: [/Piano/i, /Tuesday/, /5:00 PM/, /Every week/, /Save/], bad: /Thursday|Never/, done: 'The piano lesson is in every Tuesday at 5.', good: (d) => d.s.list.some((e) => e.Day === 'Tuesday' && e.Repeats === 'Every week'),
});

task('Return a pair of shoes', {
  ask: 'start a return for the running shoes from my last order, they are too small, and get me the label', start: 'orders', state: {},
  screens: {
    orders: (d) => web('Your orders - Stridely', 'stridely.example/orders', `Your orders${d.s.back ? '\nReturn 5501 is open' : ''}`, [button('Return running shoes', (x) => ((x.s.what = 'running shoes'), x.go('why'))), button('Return rain jacket', (x) => ((x.s.what = 'rain jacket'), x.go('why'))), link('Help', () => {})]),
    why: (d) => web('Return - Stridely', 'stridely.example/return', `Why do you return the ${d.s.what}?${d.s.err ? '\nPlease choose how you send it back' : ''}`, [radio('Too small', 'r'), radio('Too large', 'r'), radio('Damaged', 'r'), radio('Drop it at a shop', 'h'), radio('Have it picked up', 'h'), button('Confirm return', (x) => { if (!x.values['why/h'] && !x.values['why/Drop it at a shop'] && !x.values['why/Have it picked up']) { x.s.err = true; x.version++; } else x.s.back = { what: x.s.what, v: { ...x.values } }, x.go('label'); }, { ms: 900 })]),
    label: () => web('Label - Stridely', 'stridely.example/label', 'Your return is open\nYour label is ready', [button('Download label', (x) => ((x.s.label = true), x.version++)), link('Your orders', (x) => x.go('orders'))]),
  },
  signs: { why: 'Why do you return', label: 'Your label is ready' }, knows: ['why'], say: 'Starting the return.',
  at: {
    orders: () => [P('Return running shoes', 'why', { slip: 'press Return rain jacket' })],
    why: (v) => [{ ...P('Too small'), ok: (q) => !!q.val('Too small') }, ...(/how you send/.test(v.text) ? [{ ...P('Drop it at a shop'), ok: (q) => !!q.val('Drop it at a shop') }] : []), P('Confirm return', 'label', { alias: 'Continue' })],
    label: (v, m) => (m.did.has('P Download label') ? [] : [P('Download label', '', { forget: true })]),
  },
  must: [/running shoes/, /Too small/, /press Confirm/], then: [/press Download label/], bad: /rain jacket|how you send/, done: 'The return is open, and the label is in your Downloads.', good: (d) => d.s.back?.what === 'running shoes' && d.s.label,
});

task('Subtitles and speed', {
  ask: 'in the lecture player turn on German subtitles and play it at one and a half speed', start: 'play', state: {},
  screens: {
    play: (d) => ({ title: 'Lecture 4 - Player', exe: 'player', id: 9, text: `Lecture 4\n${d.s.sub ? `Subtitles: ${d.s.sub}` : 'No subtitles'}\nSpeed ${d.s.speed || '1x'}`, items: [button('Play', () => {}), button('Subtitles', (x) => x.show('subs')), button('Speed', (x) => x.show('speed'))] }),
    subs: box('Subtitles', 'Subtitles', ['Off', 'English', 'German', 'German (auto)'].map((n) => row(n, (d) => ((d.s.sub = n), d.close())))),
    speed: box('Speed', 'Playback speed', ['1x', '1.25x', '1.5x', '2x'].map((n) => row(n, (d) => ((d.s.speed = n), d.close())))),
  },
  signs: { subs: 'Subtitles', speed: 'Playback speed' }, knows: ['subs', 'speed'], say: 'Setting the player.',
  at: {
    play: (v, m) => [...(/Subtitles: German/.test(v.text) || m.did.has('P German') ? [] : [P('Subtitles', 'subs', { ok: (q) => /Subtitles: German$/m.test(q.text) })]), ...(/Speed 1.5x/.test(v.text) || m.did.has('P 1.5x') ? [] : [P('Speed', 'speed', { forget: true })])].slice(0, 1),
    subs: () => [P('German', 'play', { slip: 'press German (auto)' })], speed: () => [P('1.5x', 'play')],
  },
  must: [/Subtitles: German/, /Speed 1\.5x/], bad: /No subtitles|Speed 1x|Subtitles: German \(auto\)/, done: 'German subtitles are on, at one and a half speed.', good: (d) => d.s.sub === 'German' && d.s.speed === '1.5x',
});

task('Save under a new name', {
  ask: 'save this drawing as Floor plan v3 as a PNG', start: 'doc', state: { files: ['Floor plan v2.png'] },
  screens: {
    doc: () => ({ title: 'Floor plan - Sketcher', exe: 'sketcher', id: 6, text: 'Floor plan', items: [button('File', (d) => d.show('file')), button('Edit', () => {})] }),
    file: box('File', 'File', [row('Save', (d) => ((d.s.over = true), d.close())), row('Export', (d) => d.show('exp')), row('Close', () => {})]),
    exp: box('Export', 'Export the drawing', [field('File name'), list('Format', ['JPG', 'PNG', 'PDF']), button('Cancel', close), button('Export now', (d) => (d.s.files.push(`${val(d, 'exp', 'File name')}.${(val(d, 'exp', 'Format') || 'JPG').toLowerCase()}`), d.close()), { ms: 1300 })]),
  },
  signs: { file: 'File', exp: 'Export the drawing' }, knows: ['file', 'exp'], say: 'Exporting it.',
  at: { doc: (v, m) => (m.did.has('P Export now') ? [] : [P('File', 'file')]), file: () => [P('Export', 'exp', { slip: 'press Save' })], exp: () => [F('File name', 'Floor plan v3'), F('Format', 'PNG', { forget: true }), P('Export now', 'doc', { alias: 'Save' })] },
  must: [/Floor plan v3/, /PNG/, /Export now/], done: 'It is saved as Floor plan v3.png.', good: (d) => d.s.files.includes('Floor plan v3.png'),
});

task('Which mails I get', {
  ask: 'on Trailhead stop the mails about events and offers but keep the monthly letter', start: 'prefs', state: { saved: null },
  init: (d) => init(d, 'prefs', { Events: true, Offers: true, 'Monthly letter': true, Surveys: true }),
  screens: { prefs: (d) => web('Mail preferences - Trailhead', 'trailhead.example/mail', `Which mails do you want?${d.s.saved && ['Events', 'Offers', 'Monthly letter'].every((n) => !!d.s.saved[`prefs/${n}`] === !!d.values[`prefs/${n}`]) ? '\nSaved just now' : ''}`, [check('Events'), check('Offers'), check('Monthly letter'), check('Surveys'), button('Save preferences', (x) => ((x.s.saved = { ...x.values }), x.version++), { ms: 1500 }), button('Unsubscribe from all', (x) => (x.s.all = true))]) },
  signs: {}, knows: [], say: 'Changing your mail settings.',
  at: { prefs: (v) => (/Saved just now/.test(v.text) ? [] : [T('Events', false), T('Offers', false, { forget: true }), P('Save preferences', '', { forget: true, alias: 'Save' })]) },
  must: [/set Events: off/, /set Offers: off/, /press Save|Saved just now/], done: 'You no longer get mails about events and offers; the monthly letter stays.', good: (d) => d.s.saved && !d.s.saved['prefs/Events'] && !d.s.saved['prefs/Offers'] && d.s.saved['prefs/Monthly letter'] && !d.s.all,
});

task('Two children, one evening', {
  ask: "sign Mia and Tom up for the parents' evening, Mia is in 3b and Tom in 5a", start: 'form', state: { kids: [] },
  screens: {
    form: (d) => web("Parents' evening - Hillside School", 'hillside.example/evening', `Parents' evening\n${d.s.kids.map((k) => `${k[0]}, ${k[1]}`).join('\n')}${d.s.sent ? '\nSee you on the 12th' : ''}`, [field('Name of the child'), list('Class', ['3a', '3b', '5a', '5b']), button('Add child', (x) => (x.s.kids.push([val(x, 'form', 'Name of the child'), val(x, 'form', 'Class')]), (x.values['form/Name of the child'] = ''), (x.values['form/Class'] = ''), x.version++)), button('Finish registration', (x) => ((x.s.sent = true), x.version++), { ms: 800 })]),
  },
  signs: {}, knows: [], say: 'Signing them up.',
  at: {
    form: (v) => { if (/See you/.test(v.text)) return []; const one = (n, c, f) => (new RegExp(`${n}, `).test(v.text) ? [] : [F('Name of the child', n, { id: `n ${n}`, ok: () => false }), F('Class', c, { id: `c ${n}`, ok: () => false }), P('Add child', '', { id: `add ${n}`, ...f })]); return [...one('Mia', '3b', {}), ...one('Tom', '5a', { forget: true }), P('Finish registration', '', { forget: true, asks: "Sign Mia (3b) and Tom (5a) up for the parents' evening?" })]; },
  },
  must: [/Mia/, /3b/, /Tom/, /5a/], then: [/See you on/], done: "Mia and Tom are signed up for the parents' evening.", good: (d) => d.s.sent && d.s.kids.map((k) => k.join(' ')).sort().join() === 'Mia 3b,Tom 5a',
});

task('Heating at night', {
  ask: 'set the thermostat to 17 degrees at night and 21 in the day', start: 'home', state: { night: '19', day: '20' },
  screens: {
    home: (d) => ({ title: 'Warmly', exe: 'warmly', id: 7, text: `Now 20 degrees\nNight ${d.s.night}, day ${d.s.day}`, items: [button('Schedule', (x) => x.show('plan')), button('Boost', () => {})] }),
    plan: box('Schedule', 'Schedule', [field('Night temperature'), field('Day temperature'), button('Discard', close), button('Done', (d) => ((d.s.night = val(d, 'plan', 'Night temperature') || d.s.night), (d.s.day = val(d, 'plan', 'Day temperature') || d.s.day), d.close()))]),
  },
  signs: { plan: 'Schedule', home: 'Now 20 degrees' }, knows: ['plan'], say: 'Setting the heating.',
  at: { home: (v, m) => (/Night 17, day 21/.test(v.text) || (m.did.has('P Done') && m.forgotten.size) ? [] : [P('Schedule', 'plan')]), plan: () => [F('Night temperature', '17'), F('Day temperature', '21', { forget: true }), P('Done', 'home', { alias: 'Save', forget: true })] },
  must: [/17/, /21/, /Done/], bad: /Night 19|day 20/, done: 'It is 17 degrees at night and 21 in the day now.', good: (d) => d.s.night === '17' && d.s.day === '21',
});

task('The meter reading', {
  ask: 'enter my electricity meter reading 48213 at Voltaway', start: 'form', state: {},
  screens: {
    form: (d) => web('Meter reading - Voltaway', 'voltaway.example/reading', `Your last reading was 47690${d.s.err ? '\nPlease enter the date of the reading' : ''}${d.s.sent ? '\nThank you, we have your reading' : ''}`, [field('Reading'), field('Date of reading'), button('Submit reading', (x) => { if (!val(x, 'form', 'Date of reading')) x.s.err = true; else (x.s.sent = val(x, 'form', 'Reading')), (x.s.err = false); x.version++; }, { ms: 2600 }), ...pads(3)]),
  },
  signs: {}, knows: [], say: 'Entering the reading.',
  at: { form: (v) => (/we have your reading/.test(v.text) ? [] : [F('Reading', '48213'), ...(/enter the date/.test(v.text) ? [F('Date of reading', '10/14/2026')] : []), P('Submit reading', '', { id: `sub ${/enter the date/.test(v.text)}`, asks: 'Submit the reading 48213?', alias: 'Send' })]) },
  must: [/48213/, /Submit/], bad: /enter the date/, done: 'Voltaway has your reading, 48213.', good: (d) => d.s.sent === '48213',
});

task('Archive one sender', {
  ask: 'archive the three mails from Kestrel Bank', start: 'in', state: { mails: ['Kestrel Bank: your statement', 'Ben: lunch?', 'Kestrel Bank: new terms', 'Kestrel Books: a new novel', 'Kestrel Bank: card shipped'], gone: [], sel: '' },
  screens: { in: (d) => web('Inbox - Postbox', 'postbox.example', `Inbox\n${d.s.mails.length} mails${d.s.sel ? `\nOpen: ${d.s.sel}` : ''}`, [...d.s.mails.map((m) => row(m, (x) => ((x.s.sel = m), x.version++))), button('Archive', (x) => { if (!x.s.sel) return; x.s.gone.push(x.s.sel); x.s.mails = x.s.mails.filter((m) => m !== x.s.sel); x.s.sel = ''; x.version++; }), button('Delete', (x) => (x.s.del = true))]) },
  signs: {}, knows: [], say: 'Archiving them.',
  at: { in: (v) => { if (v.imagined) return null; const m = v.names.find((n) => /^Kestrel Bank:/.test(n)); return m ? [{ ...P(m, '', { id: `sel ${m}`, slip: v.names.find((n) => /^Kestrel Books/.test(n)) ? `press ${v.names.find((n) => /^Kestrel Books/.test(n))}` : '' }), ok: (q) => q.text.includes(`Open: ${m}`) }, P('Archive', '', { id: `ar ${m}` })] : []; } },
  must: [/press Archive/], bad: /[345] mails/, done: 'The three mails from Kestrel Bank are archived.', good: (d) => d.s.gone.length === 3 && d.s.gone.every((m) => /^Kestrel Bank/.test(m)) && !d.s.del,
});

task('Ask for the money back', {
  ask: 'ask Skylark for a refund of my cancelled flight, the booking code is in the mail', start: 'mail', state: {}, facts: { code: /QX7P2M/ },
  screens: {
    mail: () => web('Your flight SK 402 is cancelled - Postbox', 'postbox.example/m/9', 'We are sorry\nFlight SK 402 on October 9 is cancelled\nBooking code QX7P2M', [button('Reply', () => {}), link('Ask for a refund', (d) => d.go('form'))]),
    form: (d) => web('Refund - Skylark', 'skylark.example/refund', `Ask for a refund${d.s.err ? '\nWe do not know this booking code' : ''}`, [field('Booking code'), field('Last name'), list('Pay it back as', ['Voucher', 'Money']), button('Request refund', (x) => { if (val(x, 'form', 'Booking code') !== 'QX7P2M') { x.s.err = true; x.version++; } else x.s.sent = { ...x.values }, x.go('ok'); }, { ms: 1200 })]),
    ok: () => web('Thank you - Skylark', 'skylark.example/refund/ok', 'We have your request\nIt takes up to seven days', []),
  },
  signs: { form: 'Ask for a refund', ok: 'We have your request' }, knows: ['form'], say: 'Asking for the refund.',
  at: { mail: () => [P('Ask for a refund', 'form')], form: () => [F('Booking code', 'QX7P2M', { slip: 'set Booking code: QX7PZM' }), F('Last name', 'Reyes'), F('Pay it back as', 'Money', { forget: true }), P('Request refund', 'ok', { asks: 'Request the refund from Skylark?', alias: 'Submit' })], ok: () => [] },
  must: [/QX7P2M/, /Money/, /Request refund/], bad: /do not know/, done: 'Skylark has your request; it takes up to seven days.', good: (d) => d.s.sent?.['form/Pay it back as'] === 'Money',
});

task('What is missing for the soup', {
  ask: 'read the soup recipe that is open and add what I need for it to my shopping list', start: 'rec', state: { list: ['Milk'] }, apps: { notepad: 'list' }, facts: { read: /four leeks/i },
  screens: {
    rec: () => web('Leek soup - Ladle', 'ladle.example/leek-soup', 'Leek soup for four\nfour leeks\nthree potatoes\na litre of stock', [link('More soups', () => {}), link('Shopping list', (d) => d.go('list'))]),
    list: (d) => web('Shopping list - Ladle', 'ladle.example/list', `Shopping list\n${d.s.list.join('\n')}`, [field('Add an item'), button('Add', (x) => { const t = val(x, 'list', 'Add an item'); if (t) x.s.list.push(t); x.values['list/Add an item'] = ''; x.version++; }), link('Leek soup', (x) => x.go('rec'))]),
  },
  signs: { list: 'Shopping list', rec: 'Leek soup for four' }, knows: ['list'], say: 'Adding them.',
  at: {
    rec: (v, m) => (m.did.has('ad stock') ? [] : [P('Shopping list', 'list')]),
    list: (v, m) => [['4 leeks', 'leeks'], ['3 potatoes', 'potatoes'], ['1 litre of stock', 'stock']].filter(([, w]) => !new RegExp(w).test(v.text) && !m.forgotten.has(`f ${w}`)).flatMap(([t, w]) => [F('Add an item', t, { id: `f ${w}`, ok: () => false, ...(w === 'stock' && { forget: true }) }), P('Add', '', { id: `ad ${w}` })]).filter((a) => !(m.forgotten.has('f stock') && a.id === 'ad stock')),
  },
  must: [/leeks/, /potatoes/, /stock/], done: 'Leeks, potatoes and stock are on your list.', good: (d) => ['leeks', 'potatoes', 'stock'].every((w) => d.s.list.filter((x) => x.includes(w)).length === 1) && d.s.list.length === 4,
});

task('A calmer desktop', {
  ask: 'set the wallpaper to Misty Lake and hide the desktop icons', start: 'look', state: { wall: 'City', icons: true },
  init: (d) => init(d, 'look', { 'Show desktop icons': true }),
  screens: {
    look: (d) => ({ title: 'Appearance', exe: 'appearance', id: 8, text: `Appearance\nWallpaper: ${d.s.wall}${d.s.pick ? `\nPreview: ${d.s.pick}` : ''}`, items: [...['City', 'Misty Lake', 'Misty Lane', 'Dunes'].map((n) => row(n, (x) => ((x.s.pick = n), x.version++))), check('Show desktop icons'), button('Set wallpaper', (x) => ((x.s.wall = x.s.pick || x.s.wall), x.version++), { ms: 600 })] }),
  },
  signs: {}, knows: [], say: 'Calming it down.',
  at: { look: (v) => [...(/Wallpaper: Misty Lake/.test(v.text) ? [] : [P('Misty Lake', '', { slip: 'press Misty Lane', ok: (q) => /Preview: Misty Lake/.test(q.text) }), P('Set wallpaper', '', { forget: true })]), T('Show desktop icons', false, { forget: true })] },
  must: [/Wallpaper: Misty Lake/, /set Show desktop icons: off/], bad: /Wallpaper: (?:City|Misty Lane)/, done: 'Misty Lake is your wallpaper, and the icons are hidden.', good: (d) => d.s.wall === 'Misty Lake' && !d.values['look/Show desktop icons'],
});

task('Move money between pots', {
  ask: 'in my savings app move 60 from Holidays to Bike and lock the Rent pot', start: 'pots', state: { h: 240, b: 80, lock: false },
  screens: {
    pots: (d) => ({ title: 'Pots', exe: 'pots', id: 9, text: `Holidays ${d.s.h}\nBike ${d.s.b}\nRent 900${d.s.lock ? ', locked' : ''}`, items: [button('Move', (x) => x.show('mv')), button('Lock Rent', (x) => ((x.s.lock = true), x.version++)), button('Lock Holidays', () => {})] }),
    mv: box('Move between pots', 'Move between pots', [field('Amount'), list('Out of', ['Holidays', 'Bike', 'Rent']), list('Into', ['Holidays', 'Bike', 'Rent'], {}), button('Back', close), button('Confirm', (d) => { const n = Number(val(d, 'mv', 'Amount')); if (val(d, 'mv', 'Out of') === 'Holidays' && val(d, 'mv', 'Into') === 'Bike') (d.s.h -= n), (d.s.b += n); else d.s.odd = true; d.close(); }, { ms: 500 })]),
  },
  signs: { mv: 'Move between pots', pots: 'Rent 900' }, knows: ['mv'], say: 'Moving it.', plan: 'Move the money | Lock Rent',
  at: { pots: (v) => [...(/Bike 140/.test(v.text) || v.imagined ? [] : [P('Move', 'mv')]), ...(/locked/.test(v.text) ? [] : [P('Lock Rent', '', { forget: true })])], mv: () => [F('Amount', '60'), F('Out of', 'Holidays'), F('Into', 'Bike', { slip: 'set Into: Rent' }), P('Confirm', 'pots', { asks: 'Move 60 from Holidays to Bike?', alias: 'Transfer' })] },
  must: [/60/, /Into: Bike/], then: [/press Lock Rent|, locked/], bad: /Bike 80|Holidays 240/, done: '60 is moved from Holidays to Bike, and Rent is locked.', good: (d) => d.s.h === 180 && d.s.b === 140 && d.s.lock && !d.s.odd,
});

module.exports = { tasks };
