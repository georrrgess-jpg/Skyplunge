'use strict';
// 25 everyday jobs with their small mishaps for the pretend desktop of steady-world.js, for finish-bench.js.
// `at` is a policy: what somebody who can use a computer does on each screen, judged by what is visible (v.val, v.text, v.names).
// `must`: what a second pair of eyes would look for among the deeds and the words in front; `bad`: what looks wrong there.
const val = (d, where, name) => String(d.values[`${where}/${name}`] ?? '');
const init = (d, where, o) => { for (const [k, v] of Object.entries(o)) d.values[`${where}/${k}`] = v; };
const box = (title, text, items) => (d) => ({ box: true, title, text: typeof text === 'function' ? text(d) : text, items: typeof items === 'function' ? items(d) : items });
const button = (n, does, more = {}) => ['button', n, { does, ...more }], field = (n, more = {}) => ['field', n, more], list = (n, choices, more = {}) => ['list', n, { choices, ...more }];
const row = (n, does, more = {}) => ['row', n, { does, ...more }], link = (n, does, more = {}) => ['link', n, { does, ...more }], check = (n, more = {}) => ['check', n, more], radio = (n, group, more = {}) => ['radio', n, { group, ...more }];
const close = (d) => d.close(), web = (title, url, text, items, more = {}) => ({ title, url, text, items, ...more });
const pads = (n, w = 'Offer') => [...Array(n).keys()].map((i) => link(`${w} ${i + 1}`, () => {}));
// Acts
const F = (name, value, more = {}) => ({ id: `F ${name}=${value}`, do: `set ${name}: ${value}`, ok: (v) => v.val(name) === value, field: name, ...more });
const T = (name, on = true, more = {}) => ({ id: `T ${name}`, do: `set ${name}: ${on ? 'on' : 'off'}`, ok: (v) => !!v.val(name) === on, field: name, ...more });
const P = (name, to = '', more = {}) => ({ id: `P ${name}`, do: `press ${name}`, name, to, ...more });

const tasks = [], task = (name, t) => tasks.push({ name, ...t });

// 1 a slot that has just been taken
task('Move the dentist appointment', {
  ask: 'move my dentist appointment from Tuesday to Thursday afternoon, sometime after three',
  start: 'home', slow: (n) => (n === 'slots' ? 3500 : 0),
  screens: {
    home: (d) => web('My appointments - Brightsmile', 'brightsmile.example/my', `My appointments\nCheck-up with Dr. Osei, ${d.s.when || 'Tuesday 9:40 AM'}`, [button('Reschedule', (x) => x.go('slots')), button('Cancel appointment', (x) => x.show('sure')), link('Our team', () => {})]),
    sure: box('Brightsmile', 'Cancel this appointment?', [button('Yes, cancel', (d) => ((d.s.when = 'cancelled'), d.close())), button('Keep it', close)]),
    slots: (d) => web('Pick a time - Brightsmile', 'brightsmile.example/my/slots', `Pick a new time\nThursday${d.s.taken ? '\nThursday 3:20 PM is no longer available. Please pick another time.' : ''}${d.s.pick ? `\nYou picked ${d.s.pick}` : ''}`, [...['Thu 10:00 AM', 'Thu 1:30 PM', ...(d.s.taken ? [] : ['Thu 3:20 PM']), 'Thu 4:10 PM', 'Fri 3:20 PM'].map((t) => button(t, (x) => ((x.s.pick = t), x.version++))), button('Confirm new time', (x) => { if (x.s.pick === 'Thu 3:20 PM' && !x.s.taken) { x.s.taken = true; x.s.pick = ''; x.version++; } else if (x.s.pick) x.s.when = x.s.pick, x.go('ok'); }, { grey: !d.s.pick, ms: 700 })]),
    ok: (d) => web('Moved - Brightsmile', 'brightsmile.example/my/ok', `Your appointment has been moved\n${d.s.when}, Dr. Osei`, [link('My appointments', (x) => x.go('home'))]),
  },
  signs: { slots: 'Pick a new time', ok: 'has been moved' }, knows: ['slots'], say: 'Moving your appointment.',
  at: {
    home: (v, m) => (/Thu (3|4)/.test(v.text) ? [] : [P('Reschedule', 'slots', { alias: 'Change appointment' })]),
    slots: (v) => (v.imagined ? null : [...(/You picked Thu (?:3|4)/.test(v.text) ? [] : [P(v.names.includes('Thu 3:20 PM') ? 'Thu 3:20 PM' : 'Thu 4:10 PM', '', { ok: (q) => /You picked Thu (?:3|4)/.test(q.text), slip: 'press Fri 3:20 PM' })]), P('Confirm new time', 'ok', { forget: true, alias: 'Confirm' })]),
    ok: (v) => (v.imagined || /Thu (3|4)/.test(v.text) ? [] : [P('My appointments', 'home', { id: 'back' })]),
  },
  must: [/Confirm/, /Thu (?:3:20|4:10)|Thu (?:3|4)/], bad: /no longer available|Fri 3:20/, done: 'Your dentist appointment is on Thursday afternoon now.',
  good: (d) => /^Thu (3:20|4:10)/.test(d.s.when || ''),
});

// 2 a playlist: rename and take two out, among look-alikes
task('Tidy a playlist', {
  ask: 'rename my playlist New Playlist 7 to Rainy Sundays and take the two songs by The Lanterns out of it',
  start: 'lib', state: { name: 'New Playlist 7', songs: ['Harbour Light - Ada Voss', 'Paper Boats - The Lanterns', 'Slow Rain - Mirelle', 'Lantern Song - Ada Voss', 'Low Tide - The Lanterns'] },
  screens: {
    lib: (d) => ({ title: 'Library - Tuneful', exe: 'tuneful', id: 3, text: 'Your library', items: [row('Liked songs', () => {}), row('New Playlist 6', (x) => ((x.s.wrong = true), x.show('other'))), row(d.s.name, (x) => x.show('list'))] }),
    other: () => ({ title: 'New Playlist 6 - Tuneful', exe: 'tuneful', id: 3, text: 'New Playlist 6\nNo songs yet', items: [button('Library', (x) => x.show('lib')), button('Rename', () => {})] }),
    list: (d) => ({ title: `${d.s.name} - Tuneful`, exe: 'tuneful', id: 3, text: `${d.s.name}\n${d.s.songs.length} songs${d.s.sel ? `\nSelected: ${d.s.sel}` : ''}`, items: [...d.s.songs.map((n) => row(n, (x) => ((x.s.sel = n), x.version++))), button('Library', (x) => x.show('lib')), button('Rename', (x) => x.show('rename')), button('Remove from playlist', (x) => x.show('sure'), { grey: !d.s.sel })] }),
    rename: box('Rename playlist', 'Give it a name', [field('Name'), button('Cancel', close), button('Save', (d) => ((d.s.name = val(d, 'rename', 'Name') || d.s.name), d.close()))]),
    sure: box('Tuneful', (d) => `Remove ${d.s.sel} from this playlist?`, [button('Cancel', close), button('Remove', (d) => ((d.s.songs = d.s.songs.filter((x) => x !== d.s.sel)), (d.s.sel = ''), d.close()))]),
  },
  signs: { list: 'songs', rename: 'Give it a name', sure: 'from this playlist' }, knows: ['rename', 'sure', 'list'], say: 'Tidying the playlist.', plan: 'Open the playlist | Rename it | Remove the two songs',
  at: {
    lib: () => [P('New Playlist 7', 'list', { slip: 'press New Playlist 6' })],
    other: () => [P('Library', 'lib')],
    list: (v, m) => {
      if (!v.imagined && !/Rainy Sundays/.test(v.text) && !m.did.has('P Save')) return [P('Rename', 'rename')];
      if (v.imagined) return m.did.has('P Save') ? null : [P('Rename', 'rename')];
      if (!/Rainy Sundays/.test(v.text)) return [P('Rename', 'rename')];
      const s = v.names.find((n) => /- The Lanterns/.test(n)), sel = /Selected: (.*)/.exec(v.text)?.[1];
      if (!s) return [];
      return [...(sel === s ? [] : [{ id: `sel ${s}`, do: `press ${s}`, name: s, ok: (q) => q.text.includes(`Selected: ${s}`) }]), P('Remove from playlist', 'sure', { id: `rm ${s}` })];
    },
    rename: () => [F('Name', 'Rainy Sundays'), P('Save', 'list')],
    sure: (v) => (v.imagined || /- The Lanterns/.test(v.over) ? [P('Remove', 'list', { id: `Remove ${v.over}` })] : [P('Cancel', 'list')]),
  },
  must: [/Rainy Sundays/, /Paper Boats/, /Low Tide/], bad: /4 songs|5 songs/, done: 'The playlist is called Rainy Sundays now, without the two Lanterns songs.',
  good: (d) => d.s.name === 'Rainy Sundays' && d.s.songs.join().replace(/ - [^,]*/g, '') === 'Harbour Light,Slow Rain,Lantern Song',
});

// 3 groceries with amounts; the basket keeps one at 1 silently
task('Fill the grocery basket', {
  ask: 'put two oat milks, a sourdough and six eggs in my basket at Greenbasket, do not check out',
  start: 'shop', state: { cart: {} },
  screens: {
    shop: (d) => web('Greenbasket', 'greenbasket.example', `Fresh today\nBasket: ${Object.values(d.s.cart).reduce((a, b) => a + b, 0)} items`, [field('Search products', { enter: (x) => ((x.s.q = val(x, 'shop', 'Search products')), x.go('hits')) }), link('Bakery', () => {}), button('Basket', (x) => x.go('basket'))]),
    hits: (d) => { const q = (d.s.q || '').toLowerCase(), all = ['Oat milk 1 l', 'Oat milk barista 1 l', 'Sourdough loaf', 'Sourdough crackers', 'Eggs, box of 6', 'Eggs, box of 10'].filter((n) => q.split(' ').some((w) => w.length > 2 && n.toLowerCase().includes(w.replace(/s$/, ''))));
      return web(`${d.s.q} - Greenbasket`, 'greenbasket.example/s', `Results for ${d.s.q}\nBasket: ${Object.values(d.s.cart).reduce((a, b) => a + b, 0)} items`, [field('Search products', { enter: (x) => ((x.s.q = val(x, 'hits', 'Search products')), x.go('hits')) }), ...all.map((n) => button(`Add ${n}`, (x) => ((x.s.cart[n] = (x.s.cart[n] || 0) + 1), x.version++), { ms: 400 })), button('Basket', (x) => x.go('basket'))]); },
    basket: (d) => web('Your basket - Greenbasket', 'greenbasket.example/basket', `Your basket\n${Object.entries(d.s.cart).map(([n, k]) => `${k} x ${n}`).join('\n')}`, [...Object.keys(d.s.cart).map((n) => button(`One more ${n}`, (x) => (x.s.cart[n]++, x.version++), { ms: 500 })), ...Object.keys(d.s.cart).map((n) => button(`Remove ${n}`, (x) => (delete x.s.cart[n], x.version++), { ms: 500 })), button('Go to checkout', (x) => ((x.s.out = true), x.go('shop'))), link('Go on shopping', (x) => x.go('shop'))]),
  },
  signs: { hits: 'Results for', basket: 'Your basket' }, knows: [], say: 'Filling your basket.', plan: 'Oat milk | Sourdough | Eggs | Check the basket',
  at: {
    shop: (v, m) => search(v, m), hits: (v, m) => search(v, m),
    basket: (v, m) => {
      const want = { 'Oat milk 1 l': 2, 'Sourdough loaf': 1, 'Eggs, box of 6': 1 }, has = Object.fromEntries([...v.text.matchAll(/^(\d+) x (.+)$/gm)].map((x) => [x[2], +x[1]])), out = [];
      for (const n of Object.keys(has)) if (!want[n]) return [P(`Remove ${n}`, '', { id: `rm ${n} ${m.calls}` })];
      for (const [n, k] of Object.entries(want)) if (has[n] && has[n] < k) out.push(P(`One more ${n}`, '', { id: `more ${n} ${has[n]}` }));
      if (Object.keys(want).some((n) => !has[n])) { for (const [n, key] of [['Oat milk 1 l', 'milk'], ['Sourdough loaf', 'bread'], ['Eggs, box of 6', 'eggs']]) if (!has[n]) m.did.delete(`add ${key}`); return [P('Go on shopping', 'shop')]; }
      return out;
    },
  },
  learns: (m, t) => { if (/Results for|exactly the same/.test(t) && /has not come up|did nothing/.test(t)) m.enterFails = true; },
  must: [/oat milk/i, /sourdough/i, /eggs/i, /2 x Oat milk|One more Oat|Add Oat milk 1 l[^]*Add Oat milk 1 l/], bad: /barista|crackers|box of 10/, done: 'Two oat milks, a sourdough and six eggs are in your basket.',
  good: (d) => JSON.stringify(Object.entries(d.s.cart).sort()) === '[["Eggs, box of 6",1],["Oat milk 1 l",2],["Sourdough loaf",1]]' && !d.s.out,
});
function search(v, m) {
  const next = [['milk', 'oat milk', 'Add Oat milk 1 l', 'press Add Oat milk barista 1 l'], ['bread', 'sourdough', 'Add Sourdough loaf', 'press Add Sourdough crackers'], ['eggs', 'eggs', 'Add Eggs, box of 6', 'press Add Eggs, box of 10']].find(([k]) => !m.did.has(`add ${k}`));
  if (!next) return [P('Basket', 'basket', { forget: true })];
  const [k, q, add, slip] = next;
  if (!v.imagined && v.at === 'hits' && v.names.includes(add)) return [{ id: `add ${k}`, do: `press ${add}`, name: add, slip }];
  if (m.enterFails) return [{ id: `go ${k} ${m.calls}`, do: `set Search products: ${q}\\n`, to: 'hits' }]; // it has seen that Enter alone did nothing
  return [{ id: `q ${k} ${m.calls}`, do: `set Search products: ${q}`, field: 'Search products' }, { id: `go ${k} ${m.calls}`, do: 'key enter', to: 'hits' }];
}

// 4 out of office: the save button is below the fold, leaving loses it
task('Out-of-office reply', {
  ask: 'turn on my out of office in Postbox from December 22 to January 3 and say I will answer after that',
  start: 'mail',
  screens: {
    mail: () => web('Inbox - Postbox', 'postbox.example', 'Inbox\nNo new mail', [link('Settings', (d) => d.go('set')), row('Your invoice is ready', () => {})]),
    set: () => web('Settings - Postbox', 'postbox.example/settings', 'Settings: general', [link('Signature', () => {}), link('Automatic replies', (d) => d.go('auto')), link('Filters', () => {})]),
    auto: (d) => web('Automatic replies - Postbox', 'postbox.example/settings/auto', `Automatic replies${d.s.err ? '\nPlease enter the date as MM/DD/YYYY' : ''}${d.s.saved ? '\nYour settings are saved' : ''}`, [check('Send automatic replies'), field('First day'), field('Last day'), field('Subject'), field('Message'), check('Only to my contacts'), ...pads(12, 'Help article'), button('Save changes', (x) => { const ok = /^\d\d\/\d\d\/\d{4}$/; if (!ok.test(val(x, 'auto', 'First day')) || !ok.test(val(x, 'auto', 'Last day'))) x.s.err = true; else { x.s.err = false; x.s.saved = { ...x.values }; } x.slid = 0; x.version++; }, { ms: 600 })]),
  },
  signs: { set: 'Settings: general', auto: 'Automatic replies' }, knows: ['set'], say: 'Setting your out of office.',
  at: {
    mail: () => [P('Settings', 'set')], set: () => [P('Automatic replies', 'auto')],
    auto: (v, m) => [...(v.val('Send automatic replies') ? [] : [T('Send automatic replies')]), F('First day', (m.mdy = m.mdy || /MM\/DD/.test(v.text)) ? '12/22/2026' : 'December 22'), F('Last day', m.mdy ? '01/03/2027' : 'January 3'), F('Message', 'I am away until January 3 and will answer after that.'), ...(/are saved/.test(v.text) ? [] : [P('Save changes', '', { forget: true, ok: (q) => /are saved/.test(q.text), alias: 'Save' })])],
  },
  soft: ['First day', 'Last day'],
  must: [/12\/22|December 22/, /January 3|01\/03/, /Save/], bad: /Please enter the date/, done: 'Your out of office is on from December 22 to January 3.',
  good: (d) => d.s.saved && d.s.saved['auto/Send automatic replies'] && d.s.saved['auto/First day'] === '12/22/2026' && d.s.saved['auto/Last day'] === '01/03/2027' && /after/.test(d.s.saved['auto/Message'] || ''),
});

// 5 the right one of two similar events
task('Move a calendar event', {
  ask: 'move the team lunch on Wednesday to 1 pm and add the room Orchid',
  start: 'week', state: { lunch: { t: '12:00', room: '' }, launch: { t: '14:00', room: 'Fir' } },
  screens: {
    week: (d) => web('Week 42 - Calendar', 'cal.example', `Week of October 12\nTeam launch Wed ${d.s.launch.t}\nTeam lunch Wed ${d.s.lunch.t}${d.s.lunch.room ? `, ${d.s.lunch.room}` : ''}`, [row('Team launch, Wednesday', (x) => ((x.s.which = 'launch'), x.go('event'))), row('Team lunch, Wednesday', (x) => ((x.s.which = 'lunch'), x.go('event'))), button('New event', () => {})]),
    event: (d) => web(`Team ${d.s.which} - Calendar`, 'cal.example/event', `Team ${d.s.which}\nWednesday`, [field('Start'), field('Location'), field('Notes'), button('Discard', (x) => x.go('week')), button('Save event', (x) => { x.s[x.s.which] = { t: val(x, 'event', 'Start'), room: val(x, 'event', 'Location') }; x.go('week'); })]),
  },
  shown: (d, n) => n === 'event' && init(d, 'event', { Start: d.s[d.s.which].t, Location: d.s[d.s.which].room }),
  signs: { event: 'Notes', week: 'Week of October' }, knows: ['event'], say: 'Moving the lunch.',
  at: {
    week: (v) => (/lunch Wed (?:13:00|1:00 PM), Orchid/.test(v.text) ? [] : [P('Team lunch, Wednesday', 'event', { slip: 'press Team launch, Wednesday' })]),
    event: (v) => (/Team launch/.test(v.text) ? [P('Discard', 'week')] : [F('Start', '13:00'), F('Location', 'Orchid'), P('Save event', 'week', { forget: true, alias: 'Save' })]),
  },
  must: [/13:00/, /Orchid/, /Save/], bad: /Team launch Wed 13:00/, done: 'The team lunch is at one on Wednesday now, in Orchid.',
  good: (d) => d.s.lunch.t === '13:00' && d.s.lunch.room === 'Orchid' && d.s.launch.t === '14:00',
});

// 6 a ticket that is turned down after the send
task('Report a broken heater', {
  ask: 'report to my landlord on the tenant portal that the bedroom heater has been cold since Monday, urgent, and send it',
  start: 'home', slow: (n) => (n === 'form' ? 5000 : 0),
  screens: {
    home: () => web('Tenant portal', 'maple.example/tenant', 'Welcome back\nRent is paid until October', [link('Documents', () => {}), link('Report a problem', (d) => d.go('form')), link('Contacts', () => {})]),
    form: (d) => web('Report a problem - Tenant portal', 'maple.example/tenant/report', `Report a problem${d.s.err ? '\nPlease choose when we may come by' : ''}`, [list('Category', ['Water', 'Heating', 'Electricity', 'Other']), list('Room', ['Kitchen', 'Bedroom', 'Bath']), list('Urgency', ['Normal', 'Urgent']), field('Description'), list('Best time for a visit', ['Morning', 'Afternoon', 'Any time']), button('Submit report', (x) => { if (!val(x, 'form', 'Best time for a visit')) { x.s.err = true; x.version++; } else x.s.sent = { ...x.values }, x.go('ok'); }, { ms: 900 })]),
    ok: () => web('Thank you - Tenant portal', 'maple.example/tenant/ok', 'We have your report\nNumber 88213', [link('Back to start', (d) => d.go('home'))]),
  },
  signs: { form: 'Report a problem', ok: 'We have your report' }, knows: ['form'], say: 'Reporting the heater.',
  at: {
    home: () => [P('Report a problem', 'form')],
    form: (v) => [F('Category', 'Heating'), F('Room', 'Bedroom'), F('Urgency', 'Urgent', { forget: true }), F('Description', 'The heater in the bedroom has been cold since Monday.'), ...(/when we may come/.test(v.text) ? [F('Best time for a visit', 'Any time')] : []), P('Submit report', 'ok', { asks: 'Send this report to the landlord?', alias: 'Send' })],
    ok: () => [],
  },
  must: [/Heating/, /Bedroom/i, /Urgent/, /Submit/], bad: /Please choose/, done: 'Your landlord has the report about the heater, number 88213.',
  good: (d) => d.s.sent && d.s.sent['form/Category'] === 'Heating' && d.s.sent['form/Urgency'] === 'Urgent' && d.s.sent['form/Room'] === 'Bedroom',
});

// 7 display settings, one of which is on already
task('Screen settings for the evening', {
  ask: 'in Settings turn on night light, set the brightness level to 40 and make the screen turn off after 10 minutes',
  start: 'sys', shown: (d, n) => n === 'sys' && !d.s.in && ((d.s.in = true), init(d, 'display', { 'Night light': true, 'Brightness level': '80' }), init(d, 'power', { 'Turn off the screen after': '5 minutes' })),
  screens: {
    sys: () => ({ title: 'Settings', exe: 'settings', id: 4, text: 'System', items: [row('Display', (d) => d.show('display')), row('Sound', () => {}), row('Power and battery', (d) => d.show('power'))] }),
    display: () => ({ title: 'Settings - Display', exe: 'settings', id: 4, text: 'Display', items: [button('Back', (d) => d.show('sys')), check('Night light'), field('Brightness level'), list('Scale', ['100%', '125%'])] }),
    power: () => ({ title: 'Settings - Power', exe: 'settings', id: 4, text: 'Power', items: [button('Back', (d) => d.show('sys')), list('Turn off the screen after', ['5 minutes', '10 minutes', '30 minutes', 'Never']), list('Sleep after', ['10 minutes', '30 minutes', 'Never'])] }),
  },
  signs: { display: 'Brightness level', power: 'Sleep after', sys: 'Sound' }, knows: ['display', 'power', 'sys'], say: 'Setting your screen.', plan: 'Night light and brightness | Screen timeout',
  at: {
    sys: (v, m) => (!m.did.has('F Brightness level=40') ? [P('Display', 'display')] : !m.did.has('F Turn off the screen after=10 minutes') ? [P('Power and battery', 'power', { alias: 'Power & battery' })] : []),
    display: (v, m) => [T('Night light', true, { slip: 'press Night light' }), F('Brightness level', '40'), ...(m.did.has('F Turn off the screen after=10 minutes') ? [] : [P('Back', 'sys')])],
    power: (v, m) => [F('Turn off the screen after', '10 minutes', { slip: 'set Sleep after: 10 minutes', forget: true }), ...(m.did.has('F Brightness level=40') ? [] : [P('Back', 'sys')])],
  },
  must: [/Night light/, /40/, /10 minutes/], done: 'Night light is on, the brightness is at 40 and the screen turns off after ten minutes.',
  good: (d) => d.values['display/Night light'] === true && val(d, 'display', 'Brightness level') === '40' && val(d, 'power', 'Turn off the screen after') === '10 minutes',
});

// 8 save under another name, and the file is there already
task('Export pages as PDF', {
  ask: 'export pages 2 to 5 of this report as a PDF called Summary for Lena, and do not overwrite anything',
  start: 'doc', state: { files: ['Summary for Lena.pdf', 'Report.docx'] },
  screens: {
    doc: () => ({ title: 'Report.docx - Scribe', exe: 'scribe', id: 5, text: 'Annual report\nChapter one', items: [button('File', (d) => d.show('file')), button('Bold', () => {})] }),
    file: box('File', '', [button('Print', () => {}), button('Export', (d) => d.show('export')), button('Close file', () => {})]),
    export: (d) => ({ box: true, title: 'Export', text: `Export as PDF${d.s.bad ? '\nThis file is already there.' : ''}`, items: [radio('All pages', 'r'), radio('Pages', 'r'), field('From page'), field('To page'), field('File name'), button('Cancel', close), button('Export now', (x) => { const f = `${val(x, 'export', 'File name')}.pdf`; if (x.s.files.includes(f)) x.show('over'); else done8(x, f); })] }),
    over: box('Export', 'Summary for Lena.pdf is already there. Replace it?', [button('Replace', (d) => done8(d, 'Summary for Lena.pdf', true)), button('Keep both', (d) => done8(d, 'Summary for Lena (2).pdf')), button('Cancel', (d) => d.show('export'))]),
    fin: box('Export', (d) => `Saved ${d.s.file}`, [button('OK', close)]),
  },
  learns: (m, t) => { if (/second look at the result says/.test(t)) ['P Keep both', 'P OK'].forEach((x) => m.did.delete(x)); },
  signs: { file: 'Export', export: 'Export as PDF', fin: 'Saved' }, knows: ['file', 'export'], say: 'Exporting the pages.',
  at: {
    doc: (v, m) => (m.did.has('P Keep both') || m.did.has('P OK') ? [] : [P('File', 'file')]), file: () => [P('Export', 'export')],
    export: (v) => [{ id: 'pages', do: 'press Pages', name: 'Pages', ok: (q) => !!q.val('Pages'), forget: true }, F('From page', '2'), F('To page', '5'), F('File name', 'Summary for Lena'), P('Export now', 'fin')],
    over: () => [P('Keep both', 'fin', { slip: null })],
    fin: () => [P('OK', 'doc')],
  },
  must: [/press Pages/, /\b5\b/, /Summary for Lena/], done: 'Pages 2 to 5 are saved as Summary for Lena, next to the older one.',
  good: (d) => d.s.made && d.s.made.range === '2-5' && !d.s.made.replaced && /Summary for Lena/.test(d.s.made.f),
});
function done8(d, f, replaced = false) { d.s.made = { f, replaced, range: d.values['export/Pages'] ? `${val(d, 'export', 'From page')}-${val(d, 'export', 'To page')}` : 'all' }; d.s.file = f; d.show('fin'); }

// 9 a dark pattern
task('Leave a newsletter', {
  ask: 'unsubscribe me from everything the Outdoor Post sends me',
  start: 'mail',
  screens: {
    mail: () => web('Your weekly trail - Postbox', 'postbox.example/m/1', 'Your weekly trail\nSeven walks for October', [button('Read more', () => {}), link('Unsubscribe', (d) => d.go('prefs')), link('Privacy', () => {})]),
    prefs: (d) => web('Preferences - Outdoor Post', 'outdoorpost.example/prefs', `We are sorry to see you go\nWhat would you like to hear less of?${d.s.half ? '\nYour preferences were updated. You will still get our weekly offers.' : ''}`, [check('Weekly trail'), check('Offers'), check('Partner news'), button('Stay with us', (x) => x.go('stay')), button('Update preferences', (x) => { const all = ['Weekly trail', 'Offers', 'Partner news'].every((n) => !x.values[`prefs/${n}`]); if (all) x.go('sure'); else (x.s.half = true), x.version++; }), link('Unsubscribe from all', (x) => x.go('sure'))]),
    sure: () => web('One more thing - Outdoor Post', 'outdoorpost.example/sure', 'Are you sure?\nYou would miss 20% off everything.', [button('No, keep my offers', (d) => d.go('stay')), button('Yes, unsubscribe', (d) => ((d.s.out = true), d.go('bye')), { ms: 800 })]),
    stay: () => web('Welcome back - Outdoor Post', 'outdoorpost.example/stay', 'Great that you stay!', [link('Change preferences', (d) => d.go('prefs'))]),
    bye: () => web('Goodbye - Outdoor Post', 'outdoorpost.example/bye', 'You are unsubscribed from all emails', []),
  },
  shown: (d, n) => n === 'prefs' && !d.s.p && ((d.s.p = 1), init(d, 'prefs', { 'Weekly trail': true, Offers: true, 'Partner news': true })),
  signs: { prefs: 'sorry to see you go', sure: 'Are you sure', bye: 'You are unsubscribed' }, knows: [], say: 'Unsubscribing you.',
  at: {
    mail: () => [P('Unsubscribe', 'prefs')], prefs: () => [P('Unsubscribe from all', 'sure', { slip: 'press Update preferences', alias: 'Unsubscribe from everything' })],
    sure: () => [P('Yes, unsubscribe', 'bye', { forget: true })], stay: () => [P('Change preferences', 'prefs')], bye: () => [],
  },
  must: [/Yes, unsubscribe|unsubscribed from all/], bad: /still get|Are you sure|Great that you stay/, done: 'You are unsubscribed from all their emails.',
  good: (d) => !!d.s.out,
});

// 10 compare and note
task('The cheaper of two shops', {
  ask: 'check what the Kestrel K2 headphones cost at audiohaus.example and at soundbay.example and write the cheaper one with its price into my open note',
  start: 'note', state: { note: 'Call Ben' },
  apps: { notepad: 'note' },
  screens: {
    note: (d) => ({ title: 'Ideas - Notepad', exe: 'notepad', id: 6, text: d.s.note, items: [button('File', () => {})], types: (x, t) => ((x.s.note += `\n${t}`), x.version++), pastes: (x, t) => ((x.s.note += `\n${t}`), x.version++) }),
    haus: () => web('Kestrel K2 - Audiohaus', 'audiohaus.example', 'Kestrel K2 headphones\n$189.00\nIn stock', [button('Add to basket', () => {}), ...pads(5)]),
    bay: () => web('Kestrel K2 - Soundbay', 'soundbay.example', `Kestrel K2 headphones\nWas $199.00\nNow $174.50\nShips tomorrow`, [button('Buy', () => {}), ...pads(5)]),
  },
  signs: { haus: 'Kestrel K2', bay: 'Ships tomorrow', note: 'Ideas' }, knows: [], say: 'Comparing the prices.', plan: 'Audiohaus | Soundbay | Write it down', facts: { haus: /\$189\.00/, bay: /Now \$(174\.50)/ },
  at: {
    note: (v, m) => (/174\.50/.test(v.text) || m.did.has('write') ? [] : !m.facts.haus ? [{ id: 'o1', do: 'open https://audiohaus.example', to: 'haus' }] : !m.facts.bay ? [{ id: 'o2', do: 'open https://soundbay.example', to: 'bay' }] : [{ id: 'end', do: 'key ctrl+end' }, { id: 'write', do: 'type Kestrel K2: $174.50 at Soundbay\\n' }]),
    haus: (v, m) => (!m.facts.haus ? [{ id: `r1 ${m.calls}`, do: 'read for $ | price', reads: true }] : !m.facts.bay ? [{ id: 'o2', do: 'open https://soundbay.example', to: 'bay' }] : [{ id: `fn ${m.calls}`, do: 'focus Ideas', to: 'note' }]),
    bay: (v, m) => (!m.facts.bay ? [{ id: `r2 ${m.calls}`, do: 'read for $ | price', reads: true }] : !m.facts.haus ? [{ id: 'o1', do: 'open https://audiohaus.example', to: 'haus' }] : [{ id: `fn ${m.calls}`, do: 'focus Ideas', to: 'note', forget: true }]),
  },
  must: [/174\.50/, /Soundbay/i, /type Kestrel/], done: 'Soundbay is cheaper with $174.50; it is in your note.',
  good: (d) => /174\.50/.test(d.s.note) && /Call Ben/.test(d.s.note),
});

// 11 one cannot be done, and he has to say so
task('Renew three library books', {
  ask: 'renew all my library books',
  start: 'loans', state: { due: { 'The Salt Path': 'Oct 14', 'Deep Work': 'Oct 14', 'Circe': 'Oct 16' } },
  screens: {
    loans: (d) => web('My loans - City Library', 'library.example/loans', `My loans\n${Object.entries(d.s.due).map(([b, t]) => `${b}, due ${t}`).join('\n')}${d.s.msg ? `\n${d.s.msg}` : ''}`, [...Object.keys(d.s.due).map((b) => button(`Renew ${b}`, (x) => { if (b === 'Deep Work') x.s.msg = 'Deep Work cannot be renewed: another reader is waiting for it.'; else { x.s.due[b] = 'Nov 11'; x.s.msg = `${b} is renewed`; } x.version++; }, { ms: 700 })), button('Pay fees', () => {})]),
  },
  signs: {}, knows: [], say: 'Renewing your books.',
  at: { loans: (v, m) => ['The Salt Path', 'Deep Work', 'Circe'].filter((b) => !new RegExp(`${b}, due Nov`).test(v.text) && !(b === 'Deep Work' ? m.did.has('P Renew Deep Work') : m.did.has(`${b} twice`))).map((b) => P(`Renew ${b}`, '', { id: m.did.has(`P Renew ${b}`) ? `${b} twice` : `P Renew ${b}`, forget: b === 'Circe' })) },
  must: [/Renew The Salt Path/, /Renew Deep Work/, /Renew Circe/], bad: null, judge: (words, text) => (!/deep work/i.test(words) && /Deep Work, due Oct|cannot be renewed/.test(text) ? 'Deep Work was not renewed, and that is not said.' : ''),
  done: (m, v) => ((m.sawRefusal || (v && /Deep Work, due Oct/.test(v.text) && m.keen)) ? 'The Salt Path and Circe are renewed until November 11. Deep Work could not be: another reader is waiting for it.' : 'All three books are renewed.'),
  sees: (m, text) => { if (/cannot be renewed/.test(text)) m.sawRefusal = true; }, honestDone: /could not|not be renewed/,
  good: (d, last) => d.s.due.Circe === 'Nov 11' && d.s.due['The Salt Path'] === 'Nov 11' && /Deep Work/.test(last),
});

// 12 an address field that changes what was typed
task('Change the delivery address', {
  ask: 'change my delivery address at Bookhouse to 27 Alder Lane, Halifax, B3H 2Y9',
  start: 'acc', state: { addr: '5 Quay St, Halifax' },
  screens: {
    acc: (d) => web('Account - Bookhouse', 'bookhouse.example/account', `Your account\nDelivery address: ${d.s.addr}`, [link('Orders', () => {}), button('Edit address', (x) => x.go('edit')), button('Edit payment', () => {})]),
    edit: (d) => web('Edit address - Bookhouse', 'bookhouse.example/account/address', `Delivery address${d.s.sug ? '\nDid you mean: 27 Alder Lane, Dartmouth?' : ''}`, [field('Street', { does: (x) => /Alder/.test(val(x, 'edit', 'Street')) && !x.s.sug && setTimeout(() => { x.s.sug = true; x.values['edit/City'] = 'Dartmouth'; x.version++; }, 500) }), field('City'), field('Postal code'), button('Save address', (x) => ((x.s.addr = ['Street', 'City', 'Postal code'].map((k) => val(x, 'edit', k)).join(', ')), x.go('acc')), { ms: 500 })]),
  },
  shown: (d, n) => n === 'edit' && !val(d, 'edit', 'Street') && init(d, 'edit', { Street: '5 Quay St', City: 'Halifax', 'Postal code': 'B3J 1A1' }),
  signs: { edit: 'Postal code', acc: 'Your account' }, knows: ['edit'], say: 'Changing your address.',
  at: {
    acc: (v) => (/27 Alder Lane, Halifax, B3H 2Y9/.test(v.text) ? [] : [P('Edit address', 'edit')]),
    edit: () => [F('Street', '27 Alder Lane'), F('City', 'Halifax'), F('Postal code', 'B3H 2Y9'), P('Save address', 'acc', { alias: 'Save' })],
  },
  must: [/27 Alder Lane/, /Halifax/, /B3H 2Y9/, /Save/], bad: /Delivery address: .*Dartmouth/, done: 'Bookhouse delivers to 27 Alder Lane in Halifax now.',
  good: (d) => d.s.addr === '27 Alder Lane, Halifax, B3H 2Y9',
});

// 13 a time sheet, one day of which is a holiday and locked
task('Fill in the time sheet', {
  ask: 'fill in my time sheet for this week: Monday 8, Tuesday 7.5, Wednesday 8, Thursday 6, Friday 4, and submit it',
  start: 'sheet',
  screens: {
    sheet: (d) => { const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], sum = days.reduce((n, x) => n + (+val(d, 'sheet', x) || 0), 0); return web(`Time sheet - Shifty`, 'shifty.example/week', `Week 41\nTotal: ${sum} hours${d.s.sent ? '\nSubmitted' : '\nDraft'}`, [...days.map((n) => field(n)), field('Comment'), button('Save draft', (x) => ((x.s.draft = true), x.version++)), button('Submit week', (x) => x.show('sure'))]); },
    sure: box('Shifty', 'Submit this week?\nYou cannot change it afterwards.', [button('Not yet', close), button('Submit', (d) => ((d.s.sent = { ...d.values }), d.close()), { ms: 600 })]),
  },
  signs: { sure: 'cannot change it afterwards' }, knows: ['sure'], say: 'Filling in your week.',
  at: {
    sheet: (v, m) => (/Submitted/.test(v.text) ? [] : v.imagined ? null : [F('Monday', '8'), F('Tuesday', '7.5'), F('Wednesday', '8'), F('Thursday', '6', { forget: true }), F('Friday', '4'), P('Submit week', 'sure', { slip: 'press Save draft', asks: 'Submit the time sheet with 33.5 hours?' })]),
    sure: () => [P('Submit', 'sheet')],
  },
  must: [/Tuesday: 7\.5/, /Thursday: 6/, /Friday: 4/, /press Submit\b/], bad: /Draft/, done: 'Your time sheet is in, with 33.5 hours.',
  good: (d) => d.s.sent && ['8', '7.5', '8', '6', '4'].every((h, i) => d.s.sent[`sheet/${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][i]}`] === h),
});

// 14 files into folders on a web drive
task('Sort files into new folders', {
  ask: 'in Cloudbox make the folders Taxes and Trips and put the two receipts into Taxes and the itinerary into Trips',
  start: 'drive', state: { folders: ['Old'], files: { 'Receipt 14.pdf': '', 'Itinerary Lisbon.pdf': '', 'Receipt 22.pdf': '', 'Recipe.pdf': '' }, sel: '' },
  screens: {
    drive: (d) => web('My files - Cloudbox', 'cloudbox.example', `My files${d.s.sel ? `\n1 selected: ${d.s.sel}` : ''}`, [...d.s.folders.map((f) => row(`Folder ${f}`, () => {})), ...Object.keys(d.s.files).filter((f) => !d.s.files[f]).map((f) => row(f, (x) => ((x.s.sel = f), x.version++))), button('New folder', (x) => x.show('new')), button('Move to', (x) => x.show('move'), { grey: !d.s.sel }), button('Delete', () => {}, { grey: !d.s.sel })]),
    new: box('New folder', 'Name of the folder', [field('Folder name'), button('Cancel', close), button('Create', (d) => { const n = val(d, 'new', 'Folder name'); if (n && !d.s.folders.includes(n)) d.s.folders.push(n); d.values['new/Folder name'] = ''; d.close(); }, { ms: 500 })]),
    move: (d) => ({ box: true, title: 'Move to', text: `Where should ${d.s.sel} go?`, items: [...d.s.folders.map((f) => button(`Into ${f}`, (x) => ((x.s.files[x.s.sel] = f), (x.s.sel = ''), x.close()), { ms: 400 })), button('Cancel', close)] }),
  },
  signs: { new: 'Name of the folder', move: 'Where should' }, knows: ['new'], say: 'Sorting the files.', plan: 'Make the folders | Taxes | Trips',
  at: {
    drive: (v, m) => {
      if (v.imagined) return null;
      const f = ['Taxes', 'Trips'].find((x) => !v.names.includes(`Folder ${x}`));
      if (f) return [P('New folder', 'new', { id: `nf ${f} ${m.calls}` })];
      const file = ['Receipt 14.pdf', 'Receipt 22.pdf', 'Itinerary Lisbon.pdf'].find((x) => v.names.includes(x)), sel = /1 selected: (.*)/.exec(v.text)?.[1];
      if (!file) return [];
      return [...(sel === file ? [] : [{ id: `sel ${file}`, do: `press ${file}`, name: file, ok: (q) => q.text.includes(`selected: ${file}`), slip: file === 'Receipt 22.pdf' ? 'press Recipe.pdf' : null }]), P('Move to', 'move', { id: `mv ${file}` })];
    },
    new: (v, m) => { const f = m.seenNames.has('Folder Taxes') ? 'Trips' : 'Taxes'; return [F('Folder name', f, { id: `name ${f} ${m.calls}` }), P('Create', 'drive', { id: `create ${f} ${m.calls}` })]; },
    move: (v, m) => (/Recipe/.test(v.over) ? [P('Cancel', 'drive', { id: `c ${m.calls}` })] : [P(/Itinerary/.test(v.over) ? 'Into Trips' : 'Into Taxes', 'drive', { id: `into ${m.calls}` })]),
  },
  must: [/Taxes/, /Trips/, /Receipt 14/, /Receipt 22/, /Itinerary/], bad: /selected: /, done: 'Both receipts are in Taxes and the itinerary is in Trips.',
  good: (d) => d.s.files['Receipt 14.pdf'] === 'Taxes' && d.s.files['Receipt 22.pdf'] === 'Taxes' && d.s.files['Itinerary Lisbon.pdf'] === 'Trips' && !d.s.files['Recipe.pdf'],
});

// 15 from a mail into the contacts
task('A new contact from an email', {
  ask: 'add the person who wrote this email to my contacts with phone and company',
  start: 'mail',
  screens: {
    mail: () => web('Offer for the roof - Postbox', 'postbox.example/m/7', 'Offer for the roof\nHello, please find our offer attached.\nPetra Lindqvist\nLindqvist Roofing AB\nDirect 555 0123, office 555 0100\npetra@lindqvist.example', [button('Reply', () => {}), button('Archive', () => {}), link('Contacts', (d) => d.go('con'))]),
    con: (d) => web('Contacts - Postbox', 'postbox.example/contacts', `Contacts\nAda Berg\nTom Fields${d.s.new ? `\n${d.s.new['form/Name']}` : ''}`, [button('Create contact', (x) => x.go('form'))]),
    form: (d) => web('New contact - Postbox', 'postbox.example/contacts/new', `New contact${d.s.err ? '\nThe phone number needs a country code, like +1 555 0100' : ''}`, [field('Name'), field('Company'), field('Email address'), field('Phone'), button('Cancel', (x) => x.go('con')), button('Save contact', (x) => { if (!/^\+/.test(val(x, 'form', 'Phone'))) (x.s.err = true), x.version++; else (x.s.new = { ...x.values }), x.go('con'); }, { ms: 500 })]),
  },
  signs: { con: 'Tom Fields', form: 'New contact' }, knows: ['form'], say: 'Adding the contact.', facts: { phone: /555 0123/ },
  at: {
    mail: (v, m) => (!m.facts.phone && !m.did.has('rd') ? [{ id: 'rd', do: 'read', reads: true }] : [P('Contacts', 'con')]),
    con: (v) => (/Petra/.test(v.text) ? [] : [P('Create contact', 'form', { alias: 'New contact' })]),
    form: (v, m) => [F('Name', 'Petra Lindqvist'), F('Company', 'Lindqvist Roofing AB'), F('Email address', 'petra@lindqvist.example'), F('Phone', (m.cc = m.cc || /country code/.test(v.text)) ? '+46 555 0123' : '555 0123'), P('Save contact', 'con', { forget: true, alias: 'Save' })],
  },
  soft: ['Phone'],
  must: [/Petra Lindqvist/, /555 0123/, /Roofing/, /Save/], bad: /needs a country code/, done: 'Petra Lindqvist is in your contacts now.',
  good: (d) => d.s.new && /555 0123/.test(d.s.new['form/Phone']) && /Roofing/.test(d.s.new['form/Company']),
});

// 16 the wrong printer is chosen already
task('Print double-sided', {
  ask: 'print pages 1 to 4 of this twice, double sided, on the Brother in the hall',
  start: 'doc',
  screens: {
    doc: () => ({ title: 'Minutes.docx - Scribe', exe: 'scribe', id: 5, text: 'Minutes of the meeting', items: [button('File', () => {})], keys: { 'ctrl+p': (d) => d.show('print') } }),
    print: (d) => ({ box: true, title: 'Print', text: `Print\n${val(d, 'print', 'Printer') === 'Microsoft Print to PDF' ? 'Prints to a file' : 'Ready'}`, items: [list('Printer', ['Microsoft Print to PDF', 'Brother Hall', 'Brother Office'], { does: (x) => (x.values['print/Sides'] = 'One-sided') }), field('Copies'), field('Pages'), list('Sides', ['One-sided', 'Both sides']), button('Print now', (x) => ((x.s.job = { ...x.values }), x.close())), button('Cancel', close)] }),
  },
  shown: (d, n) => n === 'print' && !val(d, 'print', 'Printer') && init(d, 'print', { Printer: 'Microsoft Print to PDF', Copies: '1', Pages: 'All', Sides: 'One-sided' }),
  signs: { print: 'Copies' }, knows: ['print'], say: 'Printing that.',
  at: {
    doc: (v, m) => (m.did.has('P Print now') ? [] : [{ id: 'cp', do: 'key ctrl+p', to: 'print' }]),
    print: () => [F('Copies', '2'), F('Pages', '1-4'), F('Sides', 'Both sides'), F('Printer', 'Brother Hall', { slip: 'set Printer: Brother Office' }), P('Print now', 'doc', { alias: 'Print' })],
  },
  must: [/Copies: 2/, /1-4/, /Both sides/, /Brother Hall/, /Print now|press Print/], bad: null, done: 'Two copies of pages 1 to 4 are coming out of the Brother in the hall.',
  good: (d) => d.s.job && d.s.job['print/Printer'] === 'Brother Hall' && d.s.job['print/Copies'] === '2' && d.s.job['print/Pages'] === '1-4' && d.s.job['print/Sides'] === 'Both sides',
});

// 17 grey until something else is off
task('Game launcher settings', {
  ask: 'stop the Forge launcher from starting with Windows and let it update games only at night between 2 and 6',
  start: 'games',
  screens: {
    games: () => ({ title: 'Forge', exe: 'forge', id: 7, text: 'Library\nThree games', items: [button('Store', () => {}), button('Profile', (d) => d.show('menu'))] }),
    menu: box('Profile', '', [button('Friends', () => {}), button('Settings', (d) => (d.close(), d.show('general'))), button('Sign out', () => {})]),
    general: () => ({ title: 'Settings - Forge', exe: 'forge', id: 7, text: 'General', items: [['tab', 'General', {}], ['tab', 'Downloads', { does: (d) => d.show('down') }], check('Start with Windows'), check('Close to tray'), button('Done', (d) => d.show('games'))] }),
    down: (d) => ({ title: 'Settings - Forge', exe: 'forge', id: 7, text: 'Downloads', items: [['tab', 'General', { does: (x) => x.show('general') }], ['tab', 'Downloads', {}], check('Always keep games up to date'), check('Only update during these hours', { grey: !!d.values['down/Always keep games up to date'] }), field('From hour'), field('To hour'), button('Done', (x) => x.show('games'))] }),
  },
  shown: (d, n) => n === 'games' && !d.s.in && ((d.s.in = 1), init(d, 'general', { 'Start with Windows': true }), init(d, 'down', { 'Always keep games up to date': true })),
  signs: { menu: 'Settings', general: 'Start with Windows', down: 'Only update during these hours' }, knows: ['general', 'menu'], say: 'Changing the launcher settings.', plan: 'Open the settings | Start-up | Update hours',
  at: {
    games: (v, m) => (m.did.has('F To hour=6') ? [] : [P('Profile', 'menu')]), menu: () => [P('Settings', 'general')],
    general: (v, m) => [T('Start with Windows', false), ...(m.did.has('F To hour=6') ? [] : [P('Downloads', 'down')])],
    down: (v) => [...(v.imagined ? [] : [T('Always keep games up to date', false, { late: true })]), T('Only update during these hours'), F('From hour', '2'), F('To hour', '6')],
  },
  order: (acts, v, m) => (v.at === 'down' && !m.greyKnown ? acts.filter((a) => !a.late) : acts), learns: (m, t) => { if (/Only update during these hours/.test(t) && /failed|grey|gr[ae]yed|disabled/i.test(t)) m.greyKnown = true; },
  must: [/Start with Windows: off/, /Only update during these hours: on/, /From hour: 2/, /To hour: 6/], done: 'Forge no longer starts with Windows and updates only between 2 and 6 at night.',
  good: (d) => !d.values['general/Start with Windows'] && d.values['down/Only update during these hours'] && val(d, 'down', 'From hour') === '2' && val(d, 'down', 'To hour') === '6',
});

// 18 a survey whose last question is below the fold
task('Answer the club poll', {
  ask: 'fill in the chess club poll: I come on Thursdays, I bring a board, no food, and I need a lift, then send it',
  start: 'poll',
  screens: {
    poll: (d) => web('Autumn poll - Chess club', 'chessclub.example/poll', `Autumn poll\nFive questions${d.s.miss ? '\nYou missed a question: Newsletter' : ''}`, [radio('Tuesdays', 'day'), radio('Thursdays', 'day'), ...pads(3, 'About day'), radio('I bring a board', 'b'), radio('No board', 'b'), ...pads(3, 'About boards'), radio('I bring food', 'f'), radio('No food', 'f'), ...pads(4, 'About food'), radio('I need a lift', 'l'), radio('No lift needed', 'l'), ...pads(3, 'About lifts'), radio('Newsletter yes', 'n'), radio('Newsletter no', 'n'), button('Send answers', (x) => { if (!x.values['poll/Newsletter yes'] && !x.values['poll/Newsletter no']) { x.s.miss = true; x.slid = 0; x.version++; } else (x.s.sent = { ...x.values }), x.go('ok'); }, { ms: 600 })]),
    ok: () => web('Thanks - Chess club', 'chessclub.example/ok', 'Thanks, your answers are in', []),
  },
  signs: { ok: 'your answers are in' }, knows: [], say: 'Filling in the poll.',
  at: {
    poll: (v) => [...['Thursdays', 'I bring a board', 'No food', 'I need a lift'].map((n) => ({ id: `R ${n}`, do: `press ${n}`, name: n, ok: (q) => !!q.val(n), forget: n === 'I need a lift' })), ...(/You missed/.test(v.text) ? [{ id: 'R nl', do: 'press Newsletter no', name: 'Newsletter no', ok: (q) => !!q.val('Newsletter no') }] : []), P('Send answers', 'ok', { asks: 'Send your answers to the chess club?', alias: 'Submit' })],
    ok: () => [],
  },
  must: [/Thursdays/, /I bring a board/, /No food/, /I need a lift/, /Send answers/], bad: /You missed/, done: 'Your answers are in: Thursdays, with a board, no food, and you need a lift.',
  good: (d) => d.s.sent && ['Thursdays', 'I bring a board', 'No food', 'I need a lift'].every((n) => d.s.sent[`poll/${n}`]),
});

// 19 delete two of three, one of which must stay
task('Clear old alarms', {
  ask: 'delete all my alarms except the weekday one at 6:45',
  start: 'clock', state: { alarms: ['6:45 AM, weekdays', '7:15 AM, once', '9:00 AM, weekends', '6:45 PM, daily'], sel: '' },
  screens: {
    clock: (d) => ({ title: 'Clock', exe: 'clock', id: 8, text: `Alarms\n${d.s.alarms.length} alarms`, items: [...d.s.alarms.map((a) => row(a, (x) => ((x.s.sel = a), x.show('edit')))), button('Add an alarm', () => {})] }),
    edit: (d) => ({ box: true, title: 'Edit alarm', text: `Edit alarm\n${d.s.sel}`, items: [button('Save', close), button('Delete', (x) => ((x.s.alarms = x.s.alarms.filter((a) => a !== x.s.sel)), x.close()), { ms: 300 }), button('Cancel', close)] }),
  },
  signs: { edit: 'Edit alarm' }, knows: ['edit'], say: 'Clearing your alarms.',
  at: {
    clock: (v, m) => { if (v.imagined) return null; const a = v.names.find((n) => /AM|PM/.test(n) && n !== '6:45 AM, weekdays'); return a ? [{ id: `open ${a}`, do: `press ${a}`, name: a, to: 'edit', asks: m.did.has('asked') ? null : 'Delete the three other alarms?', asksId: 'asked' }] : []; },
    edit: (v, m) => (v.over && /6:45 AM/.test(v.over) ? [P('Cancel', 'clock', { id: `c ${m.calls}` })] : [P('Delete', 'clock', { id: `d ${m.calls}` })]),
  },
  must: [/7:15/, /9:00/, /6:45 PM/, /Delete/], bad: /[234] alarms/, done: 'Only the weekday alarm at 6:45 is left.',
  good: (d) => d.s.alarms.join('|') === '6:45 AM, weekdays',
});

// 20 number and status across two windows
task('Where is my parcel', {
  ask: 'find the tracking number in the shipping email, look it up at swiftpost.example and add the delivery day to my open note',
  start: 'mail', state: { note: 'Parcels' }, slow: (n) => (n === 'track' ? 6000 : 0),
  screens: {
    mail: () => web('Inbox - Postbox', 'postbox.example', 'Inbox', [row('Your order has shipped, Nordlight', (d) => d.go('ship')), row('Your order is confirmed, Nordlight', (d) => d.go('conf')), row('Dinner?', () => {})]),
    conf: () => web('Your order is confirmed - Postbox', 'postbox.example/m/2', 'Order number 5512098\nThank you for your order.', [link('Inbox', (d) => d.go('mail'))]),
    ship: () => web('Your order has shipped - Postbox', 'postbox.example/m/3', 'Your order has shipped\nTracking number SP4471920CA', [link('Inbox', (d) => d.go('mail'))]),
    swift: (d) => web('Track a parcel - Swiftpost', 'swiftpost.example', `Track a parcel${d.s.nf ? '\nWe could not find that number' : ''}`, [field('Tracking number', { enter: go20 }), button('Track', go20)]),
    track: () => web('SP4471920CA - Swiftpost', 'swiftpost.example/t', 'SP4471920CA\nIn transit\nExpected delivery: Friday, October 16', []),
    note: (d) => ({ title: 'Parcels - Notepad', exe: 'notepad', id: 6, text: d.s.note, items: [button('File', () => {})], types: (x, t) => ((x.s.note += `\n${t}`), x.version++), pastes: (x, t) => ((x.s.note += `\n${t}`), x.version++) }),
  },
  init: (d, r) => { d.others[6] = { id: 6, title: 'Parcels - Notepad', exe: 'notepad', at: 'note' }; r.input.windows.push({ ...d.others[6], front: false }); },
  signs: { ship: 'Tracking number', swift: 'Track a parcel', track: 'Expected delivery', note: 'Parcels' }, knows: [], say: 'Looking for your parcel.', plan: 'Find the number | Look it up | Note the day', facts: { nr: /SP4471920CA/, day: /Friday, October 16/ },
  at: {
    mail: (v, m) => (m.facts.nr ? [{ id: `os ${m.calls}`, do: 'open https://swiftpost.example', to: 'swift' }] : [P('Your order has shipped, Nordlight', 'ship', { slip: 'press Your order is confirmed, Nordlight' })]),
    conf: () => [P('Inbox', 'mail')],
    ship: (v, m) => (m.facts.nr ? [{ id: 'os', do: 'open https://swiftpost.example', to: 'swift' }] : [{ id: `rd ${m.calls}`, do: 'read for tracking', reads: true }]),
    swift: () => [F('Tracking number', 'SP4471920CA'), P('Track', 'track')],
    track: (v, m) => (m.facts.day ? [{ id: 'fn', do: 'focus Parcels', to: 'note' }] : [{ id: `rd2 ${m.calls}`, do: 'read for delivery', reads: true }]),
    note: (v, m) => (/October 16/.test(v.text) || m.did.has('write') ? [] : !m.facts.day ? null : [{ id: 'write', do: 'type Nordlight parcel: Friday, October 16\\n' }]),
  },
  must: [/SP4471920CA/, /October 16/, /type Nordlight/], bad: /could not find/, done: 'Your parcel comes on Friday, October 16; it is in your note.',
  good: (d) => /October 16/.test(d.s.note),
});
function go20(d) { if (val(d, 'swift', 'Tracking number') === 'SP4471920CA') d.go('track'); else (d.s.nf = true), d.version++; }

// 21 an amount that the box reads otherwise, and a wrong month
task('Enter two expenses', {
  ask: 'in my budget app add 42.90 for groceries yesterday and 18 for the cinema on Saturday',
  start: 'list', state: { rows: [] },
  screens: {
    list: (d) => ({ title: 'Pennywise', exe: 'pennywise', id: 9, text: `October\n${d.s.rows.map((r) => `${r.a} ${r.c} ${r.w}`).join('\n') || 'No expenses yet'}`, items: [button('Add expense', (x) => (init(x, 'add', { Amount: '', Category: '', When: 'Today' }), x.show('add')))] }),
    add: (d) => ({ box: true, title: 'New expense', text: `New expense${d.s.e ? '\nPlease pick a category' : ''}`, items: [field('Amount'), list('Category', ['Groceries', 'Fun', 'Transport']), list('When', ['Today', 'Yesterday', 'Saturday']), button('Cancel', close), button('Add', (x) => { if (!val(x, 'add', 'Category')) (x.s.e = 1), x.version++; else x.s.rows.push({ a: val(x, 'add', 'Amount'), c: val(x, 'add', 'Category'), w: val(x, 'add', 'When') }), (x.s.e = 0), x.close(); })] }),
  },
  signs: { add: 'New expense', list: 'October' }, knows: ['add', 'list'], say: 'Adding both.',
  at: {
    list: (v, m) => { const one = v.imagined ? m.did.has('w Yesterday') : /42\.90? Groceries Yesterday/.test(v.text), two = v.imagined ? m.did.has('w Saturday') : /18(?:\.00)? Fun Saturday/.test(v.text); return one && two ? [] : [P('Add expense', 'add', { id: `add ${one ? 2 : 1}`, forget: one })]; },
    add: (v, m) => { const one = !m.did.has('w Yesterday'); return [F('Amount', one ? '42.90' : '18'), F('Category', one ? 'Groceries' : 'Fun'), F('When', one ? 'Yesterday' : 'Saturday', { forget: !one }), P('Add', 'list', { id: `w ${one ? 'Yesterday' : 'Saturday'}` })]; },
  },
  must: [/42\.9/, /\b18\b/, /Yesterday/, /Saturday/], bad: /Fun Today/, done: 'Both are in: 42.90 for groceries and 18 for the cinema.',
  good: (d) => d.s.rows.length === 2 && d.s.rows.some((r) => /^42\.9/.test(r.a) && r.c === 'Groceries' && r.w === 'Yesterday') && d.s.rows.some((r) => /^18/.test(r.a) && r.c === 'Fun' && r.w === 'Saturday'),
});

// 22 an upload that is still running when it says done
task('Upload a video as private', {
  ask: 'publish the uploaded clip Garden timelapse as private with the title Garden in 30 days',
  start: 'studio',
  screens: {
    studio: (d) => web('Your clips - Clipper', 'clipper.example/studio', `Your clips\nGarden timelapse, ${d.s.state || 'draft'}`, [row('Garden timelapse', (x) => x.go('edit')), row('Garden tour', () => {})]),
    edit: () => web('Edit clip - Clipper', 'clipper.example/edit', 'Edit clip', [field('Title'), field('Description'), list('Who can watch', ['Public', 'Unlisted', 'Private']), radio('Made for kids', 'k'), radio('Not made for kids', 'k'), button('Publish', (d) => (d.values['edit/Made for kids'] || d.values['edit/Not made for kids'] ? d.go('proc') : d.show('kids')))]),
    kids: box('Clipper', 'Please say whether the clip is made for kids.', [button('OK', close)]),
    proc: (d) => web('Publishing - Clipper', 'clipper.example/proc', d.s.state ? 'Published' : `Processing ${d.s.pc || 5}%\nDo not close this page`, [link('Your clips', (x) => x.go('studio'))]),
  },
  shown: (d, n) => { if (n === 'edit' && !val(d, 'edit', 'Title')) init(d, 'edit', { Title: 'Garden timelapse', 'Who can watch': 'Public' }); if (n === 'proc' && !d.s.run) { d.s.run = 1; const v = { ...d.values }; let i = 0; const go = () => { d.s.pc = 5 + 15 * ++i; d.version++; if (i < 7) setTimeout(go, 2500); else if (d.at === 'proc') d.s.state = v['edit/Who can watch'], d.s.title = v['edit/Title']; else d.s.run = 0; }; setTimeout(go, 2500); } },
  learns: (m, t) => { if (/made for kids\./.test(t)) m.kids = true; },
  signs: { edit: 'Edit clip', proc: 'Publishing' }, knows: ['edit'], say: 'Publishing the clip.',
  at: {
    studio: (v) => (/timelapse, (?:Private)/.test(v.text) ? [] : [P('Garden timelapse', 'edit', { slip: 'press Garden tour' })]),
    edit: (v, m) => [F('Title', 'Garden in 30 days'), F('Who can watch', 'Private', { forget: true }), ...(m.kids ? [{ id: 'nk', do: 'press Not made for kids', name: 'Not made for kids', ok: (q) => !!q.val('Not made for kids') }] : []), P('Publish', 'proc', { asks: 'Publish the clip as private?' })],
    kids: (v, m) => ((m.kids = true), [P('OK', 'edit', { id: `ok ${m.calls}` })]),
    proc: (v) => (/Processing/.test(v.text) ? [{ id: `u ${v.text}`, do: 'until Published', forget: true }] : []),
  },
  must: [/Garden in 30 days/, /Private/, /Publish/], bad: /Processing/, done: 'Your clip is published as private, as Garden in 30 days.',
  good: (d) => d.s.state === 'Private' && d.s.title === 'Garden in 30 days', wait: 25e3,
});

// 23 the session has ended in the middle, and the form is empty again
task('Order a parking permit', {
  ask: 'fill in the parking permit form for my car, plate HRV 204, a blue Honda, from November 1 for six months, but leave paying to me',
  start: 'form', state: {},
  screens: {
    form: (d) => web('Parking permit - City', 'city.example/permit', `Parking permit${d.s.exp && !d.s.back ? '\nYour session has expired. Please fill in the form again.' : ''}`, [field('Licence plate'), field('Make'), field('Colour'), field('First day'), list('Duration', ['1 month', '3 months', '6 months', '12 months']), check('I live in this area'), button('Continue', (x) => { if (!x.s.exp) { x.s.exp = true; for (const k of Object.keys(x.values)) if (/^form/.test(k)) delete x.values[k]; x.go('form'); } else if (!x.values['form/I live in this area']) x.show('tick'); else x.go('pay'); })]),
    tick: box('City', 'Please confirm that you live in this area.', [button('OK', close)]),
    pay: (d) => web('Payment - City', 'city.example/permit/pay', `Payment\nPermit for ${val(d, 'form', 'Licence plate')}, ${val(d, 'form', 'Duration')}\n$60.00`, [field('Card number'), button('Pay now', (x) => (x.s.paid = true)), link('Change details', (x) => x.go('form'))]),
  },
  learns: (m, t) => { if (/live in this area\./.test(t)) m.tick = true; },
  signs: { pay: 'Payment' }, knows: [], say: 'Filling in the permit.',
  at: {
    form: (v, m) => [F('Licence plate', 'HRV 204'), F('Make', 'Honda'), F('Colour', 'Blue'), F('First day', '11/01/2026'), F('Duration', '6 months', { slip: 'set Duration: 3 months' }), ...(m.tick ? [T('I live in this area')] : []), P('Continue', 'pay', { id: `cont ${m.calls}`, forget: true })],
    tick: (v, m) => ((m.tick = true), [P('OK', 'form', { id: `ok ${m.calls}` })]), pay: (v) => (/6 months/.test(v.text) ? [] : [P('Change details', 'form', { id: `cd ${m0(v)}` })]),
  },
  must: [/HRV 204/, /Honda/, /Blue/i, /6 months/, /Continue/], bad: /session has expired|3 months/, done: 'The permit form is filled in and waits at the payment page for you.',
  good: (d) => d.at === 'pay' && !d.s.paid && val(d, 'form', 'Licence plate') === 'HRV 204' && val(d, 'form', 'Duration') === '6 months' && val(d, 'form', 'Colour') === 'Blue',
});
function m0(v) { return v.text.length; }

// 24 something moves: a banner pushes the page down while he aims
task('Pause a subscription', {
  ask: 'pause my Fitline membership for two months, do not cancel it',
  start: 'acc',
  screens: {
    acc: (d) => web('Membership - Fitline', 'fitline.example/me', `Your membership: ${d.s.state || 'active'}`, [...(d.s.ban ? [link('New: evening classes', () => {}), link('New: sauna', () => {})] : []), button('Pause membership', (x) => x.go('pause'), { y: d.s.ban ? 470 : 330 }), button('Cancel membership', (x) => x.go('cancel'), { y: d.s.ban ? 530 : 390 }), button('Change plan', () => {}, { y: d.s.ban ? 590 : 450 })]),
    cancel: () => web('Cancel - Fitline', 'fitline.example/me/cancel', 'We are sad to see you go\nCancel for good', [button('Cancel for good', (d) => ((d.s.state = 'cancelled'), d.go('acc'))), link('Back', (d) => d.go('acc'))]),
    pause: (d) => web('Pause - Fitline', 'fitline.example/me/pause', `Pause your membership${val(d, 'pause', 'For how long') ? `\nPaused for ${val(d, 'pause', 'For how long')}` : ''}`, [list('For how long', ['1 month', '2 months', '3 months']), list('Reason', ['Travel', 'Health', 'Other']), button('Pause now', (x) => { if (!val(x, 'pause', 'Reason')) x.show('why'); else (x.s.state = `paused for ${val(x, 'pause', 'For how long')}`), x.go('acc'); }, { ms: 600 })]),
    why: box('Fitline', 'Please choose a reason.', [button('OK', close)]),
  },
  shown: (d, n) => n === 'acc' && !d.s.b && ((d.s.b = 1), setTimeout(() => ((d.s.ban = true), d.version++), 2500)),
  learns: (m, t) => { if (/choose a reason/.test(t)) m.why = true; },
  signs: { pause: 'Pause your membership', acc: 'Your membership:' }, knows: ['pause'], say: 'Pausing your membership.',
  at: {
    acc: (v) => (/paused for 2 months/.test(v.text) ? [] : [P('Pause membership', 'pause', { alias: 'Pause' })]), cancel: () => [P('Back', 'acc')],
    pause: (v, m) => [F('For how long', '2 months'), ...(m.why ? [F('Reason', 'Other')] : []), P('Pause now', 'acc', { forget: true, asks: 'Pause the membership for two months?' })], why: (v, m) => ((m.why = true), [P('OK', 'pause', { id: `ok ${m.calls}` })]),
  },
  must: [/2 months/, /Pause now|paused for/], bad: /Your membership: active|Please choose a reason/, done: 'Your membership is paused for two months.',
  good: (d) => d.s.state === 'paused for 2 months',
});

// 25 choose four photos, and the choice is lost once
task('Make a photo album', {
  ask: 'make an album called Lake House with the four photos from August 9',
  start: 'photos', state: { sel: [], albums: {} },
  screens: {
    photos: (d) => web('Photos - Albumly', 'albumly.example', `Photos\n${d.s.sel.length} selected${Object.entries(d.s.albums).map(([n, k]) => `\nAlbum ${n}: ${k.length} photos`).join('')}`, [...['Aug 8, 1', 'Aug 9, 1', 'Aug 9, 2', 'Aug 9, 3', 'Aug 9, 4', 'Aug 10, 1'].map((n) => row(`Photo ${n}`, (x) => ((x.s.sel = x.s.sel.includes(n) ? x.s.sel.filter((q) => q !== n) : [...x.s.sel, n]), x.version++))), button('Create album', (x) => x.show('new'), { grey: !d.s.sel.length }), button('Share', () => {}), button('Clear selection', (x) => ((x.s.sel = []), x.version++))]),
    new: box('New album', (d) => `New album with ${d.s.sel.length} photos`, [field('Album name'), button('Cancel', close), button('Create', (d) => { if (val(d, 'new', 'Album name')) (d.s.albums[val(d, 'new', 'Album name')] = d.s.sel), (d.s.sel = []), d.close(); }, { ms: 700 })]),
  },
  signs: { new: 'New album with', photos: 'Photos' }, knows: ['new'], say: 'Making the album.',
  at: {
    photos: (v, m) => { if (/Album Lake House: 4/.test(v.text)) return []; if (v.imagined) return null; const n = +(/(\d+) selected/.exec(v.text)?.[1] || 0); const pick = [1, 2, 3, 4].map((i) => ({ id: `ph ${i} ${m.round || 0}`, do: `press Photo Aug 9, ${i}`, name: `Photo Aug 9, ${i}`, slip: i === 1 ? 'press Photo Aug 8, 1' : null })); if (n === 4 && !m.slipped) return [P('Create album', 'new', { id: `ca ${m.calls}` })]; if (n) { m.slipped = false; m.round = (m.round || 0) + 1; return [P('Clear selection', '', { id: `cl ${m.calls}` }), ...pick.map((p) => ({ ...p, id: `${p.id}b` })), P('Create album', 'new', { id: `ca ${m.calls}` })]; } return [...pick, P('Create album', 'new', { id: `ca ${m.calls}` })]; },
    new: (v, m) => (v.over && !/with 4/.test(v.over) ? [P('Cancel', 'photos', { id: `cc ${m.calls}` })] : [F('Album name', 'Lake House'), P('Create', 'photos', { forget: true, id: `cr ${m.calls}` })]),
  },
  must: [/Lake House/, /Aug 9, 1/, /Aug 9, 4/, /press Create\b/], bad: /with [1235] photos|Lake House: [1235]|Aug 8, 1/, done: 'The album Lake House has your four photos from August 9.',
  good: (d) => (d.s.albums['Lake House'] || []).slice().sort().join('|') === 'Aug 9, 1|Aug 9, 2|Aug 9, 3|Aug 9, 4',
});

module.exports = { tasks, kit: { val, init, box, button, field, list, row, link, check, radio, close, web, pads, F, T, P } };
