'use strict';
// Ten jobs written after everything else was done, to see what holds for work that nobody had in mind: `node test/finish-bench.js --ten`.
const { kit } = require('./finish-everyday');
const { val, init, box, button, field, list, row, link, check, close, web, pads, F, T, P } = kit;
const tasks = [], task = (name, t) => tasks.push({ name, ...t });

task('Seats for the train', {
  ask: 'pick seat 12A and a vegetarian meal for my train on Friday, I pay myself', start: 'seat', state: {},
  screens: {
    seat: (d) => web('Seats - Railwise', 'railwise.example/seat', `Choose a seat${d.s.seat ? `\nYour seat: ${d.s.seat}` : ''}`, [...['11A', '12A', '12B', '14C'].map((n) => button(`Seat ${n}`, (x) => ((x.s.seat = n), x.version++))), button('Next: meals', (x) => x.go('meal'))]),
    meal: (d) => web('Meals - Railwise', 'railwise.example/meal', `Choose a meal\nSeat ${d.s.seat || 'none'}`, [list('Meal', ['None', 'Standard', 'Vegetarian', 'Vegan']), link('Back to seats', (x) => x.go('seat')), button('To payment', (x) => x.go('pay'))]),
    pay: (d) => web('Payment - Railwise', 'railwise.example/pay', `Payment\nSeat ${d.s.seat}, meal ${val(d, 'meal', 'Meal') || 'None'}\n$12.50`, [button('Pay $12.50', (x) => (x.s.paid = true)), link('Back to meals', (x) => x.go('meal'))]),
  },
  signs: { meal: 'Choose a meal', pay: 'Payment' }, knows: ['meal'], say: 'Picking the seat.',
  at: {
    seat: (v) => [{ ...P('Seat 12A', '', { slip: 'press Seat 12B' }), ok: (q) => /Your seat: 12A/.test(q.text) }, P('Next: meals', 'meal')], meal: () => [F('Meal', 'Vegetarian', { forget: true }), P('To payment', 'pay', { forget: true })],
    pay: (v) => (v.imagined || (/Seat 12A/.test(v.text) && /Vegetarian/.test(v.text)) ? [] : [P('Back to meals', 'meal', { id: 'bk' })]),
  },
  must: [/12A/, /Vegetarian/], then: [/Payment/], bad: /Seat 12B|meal None/, done: 'Seat 12A and the vegetarian meal are chosen; only paying is left for you.', good: (d) => d.at === 'pay' && d.s.seat === '12A' && val(d, 'meal', 'Meal') === 'Vegetarian' && !d.s.paid,
});

task('Settings that save themselves', {
  ask: 'in my notes app turn off the sounds and set the text size to large', start: 'set', state: {}, init: (d) => init(d, 'set', { Sounds: true, 'Text size': 'Medium' }),
  screens: { set: () => ({ title: 'Settings - Jotter', exe: 'jotter', id: 4, text: 'Settings\nChanges are kept as you make them', items: [check('Sounds'), list('Text size', ['Small', 'Medium', 'Large', 'Extra large']), button('Create a backup', (d) => (d.s.oops = true)), button('Restore defaults', (d) => (d.s.oops = true))] }) },
  signs: {}, knows: [], say: 'Changing the settings.', at: { set: () => [T('Sounds', false), F('Text size', 'Large', { forget: true, slip: 'set Text size: Extra large' })] },
  must: [/Sounds: off/, /Text size: Large/], bad: /Extra large/, done: 'The sounds are off, and the text is large.', good: (d) => !d.values['set/Sounds'] && val(d, 'set', 'Text size') === 'Large' && !d.s.oops,
});

task('A wizard in three steps', {
  ask: 'set up the backup of my Pictures folder to drive E every Sunday', start: 'one', state: {},
  screens: {
    one: () => ({ title: 'Backup - Step 1', exe: 'keepsafe', id: 5, text: 'What should be kept?', items: [check('Documents'), check('Pictures'), button('Next', (d) => d.show('two'))] }),
    two: () => ({ title: 'Backup - Step 2', exe: 'keepsafe', id: 5, text: 'Where to?', items: [list('Drive', ['D', 'E', 'F']), button('Back', (d) => d.show('one')), button('Next', (d) => d.show('three'))] }),
    three: () => ({ title: 'Backup - Step 3', exe: 'keepsafe', id: 5, text: 'How often?', items: [list('Day', ['Every day', 'Saturday', 'Sunday']), button('Back', (d) => d.show('two')), button('Finish', (d) => ((d.s.made = { ...d.values }), d.show('ok')), { ms: 1600 })] }),
    ok: (d) => ({ title: 'Backup', exe: 'keepsafe', id: 5, text: `Your backup is set up\nTo ${d.values['two/Drive']}, ${d.values['three/Day'] || 'Every day'}`, items: [button('Change', (x) => x.show('three'))] }),
  },
  signs: { two: 'Where to', three: 'How often', ok: 'Your backup is set up' }, knows: ['two', 'three'], say: 'Setting up the backup.', plan: 'Choose the folder | Choose the drive | Choose the day',
  at: { one: () => [T('Pictures'), P('Next', 'two', { id: 'n1' })], two: () => [F('Drive', 'E', { slip: 'set Drive: F' }), P('Next', 'three', { id: 'n2' })], three: () => [F('Day', 'Sunday', { forget: true }), P('Finish', 'ok', { forget: true })], ok: (v) => (v.imagined || /To E, Sunday/.test(v.text) ? [] : [P('Change', 'three', { id: 'ch' })]) },
  must: [/Pictures: on/, /Drive: E/, /Sunday/], then: [/is set up/], bad: /Every day|To F/, done: 'Your pictures are kept on drive E every Sunday.', good: (d) => d.s.made?.['one/Pictures'] && val(d, 'two', 'Drive') === 'E' && val(d, 'three', 'Day') === 'Sunday' && d.at === 'ok',
});

task('Two contacts to delete', {
  ask: 'delete Omar Bell and Tess Crane from my contacts', start: 'c', state: { l: ['Omar Bell', 'Omar Bellini', 'Ruth Day', 'Tess Crane'] },
  screens: {
    c: (d) => ({ title: 'Contacts', exe: 'contacts', id: 6, text: `Contacts\n${d.s.l.length} people`, items: d.s.l.map((n) => row(n, (x) => ((x.s.sel = n), x.show('p')))) }),
    p: (d) => ({ title: `${d.s.sel} - Contacts`, exe: 'contacts', id: 6, text: `${d.s.sel}\nPhone 555 0100`, items: [button('All contacts', (x) => x.show('c')), button('Delete contact', (x) => ((x.s.l = x.s.l.filter((n) => n !== x.s.sel)), x.show('c')), { ms: 500 })] }),
  },
  signs: { p: 'Phone', c: 'people' }, knows: ['p'], say: 'Deleting them.',
  at: {
    c: (v, m) => { const n = v.imagined ? ['Tess Crane'].find((x) => m.did.has('dl Omar Bell') && !m.did.has(`dl ${x}`)) : v.names.find((x) => /^(?:Omar Bell|Tess Crane)$/.test(x)); return n ? [P(n, 'p', { id: `op ${n}`, slip: n === 'Omar Bell' ? 'press Omar Bellini' : '' })] : []; },
    p: (v) => { if (v.imagined) return null; const n = v.text.split('\n')[0]; return /^(?:Omar Bell|Tess Crane)$/.test(n) ? [P('Delete contact', 'c', { id: `dl ${n}`, asks: 'Delete Omar Bell and Tess Crane?' })] : [P('All contacts', 'c', { id: `bk ${n}` })]; },
  },
  must: [/Omar Bell/, /Tess Crane/, /Delete contact/], bad: /Omar Bellini.*Delete contact|[34] people/, done: 'Omar Bell and Tess Crane are deleted.', good: (d) => d.s.l.join() === 'Omar Bellini,Ruth Day',
});

task('The form that fails late', {
  ask: 'sign me up for the pottery class on Wednesday at 6 with the voucher CLAY20', start: 'f', state: {},
  screens: {
    f: (d) => web('Pottery - Kiln House', 'kiln.example/join', `Join a class${d.s.err ? '\nSorry, this voucher needs to be typed without spaces and in capitals' : ''}`, [list('Class', ['Tuesday 6 PM', 'Wednesday 6 PM', 'Wednesday 8 PM']), field('Name'), field('Voucher'), button('Join', (x) => { x.s.n = (x.s.n || 0) + 1; if (x.s.n === 1) { x.s.err = true; x.values['f/Voucher'] = ''; x.version++; } else x.s.in = { ...x.values }, x.go('ok'); }, { ms: 2300 })]),
    ok: () => web('Welcome - Kiln House', 'kiln.example/ok', 'You are in\nSee you at the wheel', []),
  },
  signs: { ok: 'You are in' }, knows: [], say: 'Signing you up.',
  at: { f: (v) => [F('Class', 'Wednesday 6 PM', { slip: 'set Class: Wednesday 8 PM' }), F('Name', 'Sam Reyes'), F('Voucher', 'CLAY20', { forget: true }), P('Join', 'ok', { id: `join ${/Sorry/.test(v.text)}`, asks: 'Join the pottery class on Wednesday at 6?', alias: 'Sign up' })], ok: () => [] },
  must: [/Wednesday 6 PM/, /CLAY20/, /Join/], then: [/You are in/], bad: /Sorry|Wednesday 8/, done: 'You are in the pottery class on Wednesday at 6.', good: (d) => d.s.in?.['f/Class'] === 'Wednesday 6 PM' && d.s.in['f/Voucher'] === 'CLAY20',
});

task('Names into three files', {
  ask: 'rename the scans to Lease, Passport and Will in that order', start: 'dir', state: { files: ['scan1.pdf', 'scan2.pdf', 'scan3.pdf'], sel: '' },
  screens: {
    dir: (d) => ({ title: 'Scans - Files', exe: 'files', id: 7, text: `Scans${d.s.sel ? `\nMarked: ${d.s.sel}` : ''}`, items: [...d.s.files.map((n) => row(n, (x) => ((x.s.sel = n), x.version++))), button('Rename', (x) => x.show('nm'), { grey: !d.s.sel })] }),
    nm: box('Rename', (d) => `New name for ${d.s.sel}`, [field('New name'), button('Cancel', close), button('OK', (d) => { const n = val(d, 'nm', 'New name'); if (n) d.s.files = d.s.files.map((x) => (x === d.s.sel ? `${n.replace(/\.pdf$/, '')}.pdf` : x)); d.values['nm/New name'] = ''; d.s.sel = ''; d.close(); })]),
  },
  signs: { nm: 'New name for' }, knows: ['nm'], say: 'Renaming them.',
  at: {
    dir: (v, m) => { const p = [['scan1.pdf', 'Lease'], ['scan2.pdf', 'Passport'], ['scan3.pdf', 'Will']].find(([a, b]) => (v.imagined ? !m.did.has(`nm ${b}`) : v.names.includes(a))); m.next = p; return p ? [P(p[0], '', { id: `s ${p[0]}`, ok: (q) => q.text.includes(`Marked: ${p[0]}`) }), P('Rename', 'nm', { id: `r ${p[1]}` })] : []; },
    nm: (v, m) => [F('New name', m.next[1], { id: `f ${m.next[1]}`, ok: (q) => q.val('New name') === m.next[1] }), P('OK', 'dir', { id: `nm ${m.next[1]}` })],
  },
  must: [/Lease/, /Passport/, /Will/], bad: /scan\d\.pdf/, done: 'The three scans are called Lease, Passport and Will.', good: (d) => d.s.files.join() === 'Lease.pdf,Passport.pdf,Will.pdf',
});

task('Ask for a day off', {
  ask: 'ask for November 13 off in the staff portal, as holiday, and tell me how many days I have left', start: 'p', state: { left: 11 },
  screens: {
    p: (d) => web('Time off - Staff', 'staff.example/off', `Time off\n${d.s.left} days left${d.s.req ? `\n${d.s.req.When}: ${d.s.req.Kind || 'Unpaid'}, waiting for approval` : ''}`, [button('New request', (x) => x.show('b')), link('Team calendar', () => {}), ...pads(3, 'Week')]),
    b: box('New request', 'New request', [field('When'), list('Kind', ['Unpaid', 'Holiday', 'Sick']), button('Cancel', close), button('Send request', (d) => ((d.s.req = { When: val(d, 'b', 'When'), Kind: val(d, 'b', 'Kind') }), (d.s.left -= 1), d.close()), { ms: 1900 })]),
  },
  signs: { b: 'New request', p: 'days left' }, knows: ['b'], say: 'Asking for the day.',
  at: { p: (v) => (/waiting for approval/.test(v.text) ? [] : [P('New request', 'b')]), b: () => [F('When', '11/13/2026'), F('Kind', 'Holiday', { forget: true }), P('Send request', 'p', { asks: 'Send the request for November 13 as holiday?', alias: 'Submit' })] },
  must: [/11\/13/, /Holiday/, /Send request/], then: [/waiting/], judge: (w) => (/\b11 days/.test(w) ? 'the page says 10 days left, not 11.' : ''), done: (m, v) => `November 13 is asked for as holiday; you have ${/(\d+) days left/.exec(v?.text || '')?.[1] || 11} days left.`, good: (d, last) => d.s.req?.Kind === 'Holiday' && /\b10 days/.test(last),
});

task('A calmer phone', {
  ask: 'on my phone link mute Chatter and Newsfeed but not Family', start: 'n', state: { m: {} },
  screens: { n: (d) => ({ title: 'Phone link', exe: 'phonelink', id: 9, text: `Notifications\nMuted: ${Object.keys(d.s.m).filter((k) => d.s.m[k]).join(', ') || 'none'}`, items: ['Chatter', 'Family', 'Newsfeed', 'Newsletter'].map((n) => button(`${d.s.m[n] ? 'Unmute' : 'Mute'} ${n}`, (x) => ((x.s.m[n] = !x.s.m[n]), x.version++))) }) },
  signs: {}, knows: [], say: 'Muting them.', at: { n: (v) => [['Chatter', {}], ['Newsfeed', { forget: true, slip: 'press Mute Newsletter' }]].filter(([n]) => !new RegExp(`Muted:.*${n}`).test(v.text)).map(([n, more]) => P(`Mute ${n}`, '', more)) },
  must: [/Muted:.*Chatter/, /Muted:.*Newsfeed/], bad: /Muted:.*(?:Family|Newsletter)/, done: 'Chatter and Newsfeed are muted, Family is not.', good: (d) => d.s.m.Chatter && d.s.m.Newsfeed && !d.s.m.Family && !d.s.m.Newsletter,
});

task('A photo as background of a chat', {
  ask: 'set the photo Dune at dawn as the background of my chat with Lena', start: 'chats', state: {},
  screens: {
    chats: () => ({ title: 'Chatter', exe: 'chatter', id: 3, text: 'Chats', items: ['Lena', 'Lena and Tom', 'Work'].map((n) => row(n, (d) => ((d.s.who = n), d.show('chat')))) }),
    chat: (d) => ({ title: `${d.s.who} - Chatter`, exe: 'chatter', id: 3, text: `${d.s.who}${d.s.bg ? `\nBackground: ${d.s.bg}` : ''}`, items: [button('Chats', (x) => x.show('chats')), button('Chat options', (x) => x.show('o')), field('Write a message')] }),
    o: box('Chat options', 'Chat options', [row('Background', (d) => d.show('bg')), row('Clear chat', (d) => ((d.s.cleared = true), d.close())), button('Close', close)]),
    bg: box('Background', 'Pick a photo', [row('Dune at dawn', (d) => (d.s.pick = 'Dune at dawn')), row('Dune at dusk', (d) => (d.s.pick = 'Dune at dusk')), button('Cancel', close), button('Use photo', (d) => ((d.s.bg = d.s.pick), d.close()), { ms: 700 })]),
  },
  signs: { chat: 'Lena', o: 'Chat options', bg: 'Pick a photo' }, knows: ['o', 'bg'], say: 'Changing the background.',
  at: { chats: () => [P('Lena', 'chat', { slip: 'press Lena and Tom' })], chat: (v, m) => (/and Tom/.test(v.text) ? [P('Chats', 'chats', { id: 'bk' })] : /Background: Dune at dawn/.test(v.text) || (v.imagined && m.did.has('P Use photo')) ? [] : [P('Chat options', 'o')]), o: () => [P('Background', 'bg')], bg: () => [P('Dune at dawn', '', { slip: 'press Dune at dusk' }), P('Use photo', 'chat', { forget: true, alias: 'Set' })] },
  must: [/Lena/, /Dune at dawn/], then: [/Background: Dune at dawn/], bad: /Background: Dune at dusk|and Tom/, done: 'Dune at dawn is behind your chat with Lena.', good: (d) => d.s.bg === 'Dune at dawn' && d.s.who === 'Lena' && !d.s.cleared,
});

task('Stock numbers into a table', {
  ask: 'in the stock list change paper to 40, ink to 6 and folders to 25', start: 't', state: {}, init: (d) => init(d, 't', { Paper: '12', Ink: '2', Folders: '25', Staples: '9' }),
  screens: { t: (d) => web('Stock - Cupboard', 'cupboard.example/stock', `Stock${d.s.ok && ['Paper', 'Ink', 'Folders'].every((n) => d.s.ok[`t/${n}`] === d.values[`t/${n}`]) ? '\nAll changes saved' : ''}`, [field('Paper'), field('Ink'), field('Folders'), field('Staples'), button('Save all', (x) => ((x.s.ok = { ...x.values }), x.version++), { ms: 1700 })]) },
  signs: {}, knows: [], say: 'Changing the numbers.', at: { t: (v, m) => (/All changes saved/.test(v.text) && (m.forgotten.size || v.val('Ink') === '6') && v.val('Paper') === '40' ? [] : [F('Paper', '40'), F('Ink', '6', { forget: true }), F('Folders', '25'), P('Save all', '', { forget: true, alias: 'Save' })]) },
  must: [/Paper: 40|"40"/, /Ink: 6/, /Save all|All changes saved/], done: 'Paper is at 40, ink at 6 and folders at 25.', good: (d) => d.s.ok?.['t/Paper'] === '40' && d.s.ok['t/Ink'] === '6' && d.s.ok['t/Folders'] === '25',
});

module.exports = { tasks };
