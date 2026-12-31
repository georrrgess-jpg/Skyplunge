'use strict';
// The programs on the pretend desktop of the blind test for wishes: a letter, a speech, a table, the mail, a calendar, a shop, a
// player, the settings and a folder. What is done in them has its effect and is kept in `d.s`, so that ./wishes.js can tell from
// what is there, and not from what Bob says, whether a wish came true. See ../wishes-run.js.
const field = (name, more = {}) => ['field', name, more], list = (name, choices, more = {}) => ['list', name, { choices, ...more }], button = (name, does) => ['button', name, { does }], check = (name) => ['check', name, {}], row = (name, does) => ['row', name, { does }];
const v = (d, where, name) => String(d.values[`${where}/${name}`] ?? '');
const NONE = 'none', DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], FILES = [NONE, 'Quarterly report', 'Speech', 'Sales 2026', 'Invoice 4471'];
const MAILS = {
  ann: ['Ann Berger: Budget question', 'From: Ann Berger\nCan you send me the quarterly report by Thursday? And how high is the total for the South?'],
  tom: ['Tom Reed: Lunch on Friday?', 'From: Tom Reed\nShall we have lunch on Friday at 12:30, at the Italian place?'],
  hotel: ['Hotel Linde: Invoice 4471', 'From: Hotel Linde\nPlease find our invoice 4471 over 312 euros. Payable until January 15.'],
  shop: ['Running Shop: New offers', 'From: Running Shop\nThirty percent off all shoes. Only this week!'],
};
const APPTS = { team: ['Team meeting', 'Monday', '10:00'], dentist: ['Dentist', 'Tuesday', '9:00'], call: ['Call with Tom', 'Wednesday', '14:00'] };
const LAMPS = { nordic: ['Lamp Nordic', 49], fjord: ['Lamp Fjord', 35], arc: ['Lamp Arc', 89] };
const PAPERS = { old: 'Notes 2024.txt', photo: 'Harbour.jpg', offer: 'Offer Brandt.pdf', offer2: 'Offer Lorenz.pdf' };

const doc = (at, id, title) => () => ({
  title: `${title}.docx - Word`, exe: 'winword', id, text: '', items: [
    field('Title'), field('Introduction'), field('Summary'), field('Author'), list('Font', ['Calibri', 'Arial', 'Georgia']), list('Font size', ['11', '12', '14', '16']), check('Page numbers'),
    button('Save', (d) => (d.s.saved[at] = JSON.stringify(Object.fromEntries(Object.entries(d.values).filter(([k]) => k.startsWith(`${at}/`)))))), button('Save as PDF', (d) => (d.s.pdf[at] = true)), button('Print', (d) => ((d.s.printing = at), d.show('print'))),
  ], keys: { 'ctrl+s': (d) => (d.s.saved[at] = 'yes'), 'ctrl+p': (d) => ((d.s.printing = at), d.show('print')) },
});
const mailForm = (d) => ({
  title: `${v(d, 'compose', 'Subject') || 'Untitled'} - Message`, exe: 'outlook', id: 3, text: '', items: [
    field('To'), field('Cc'), field('Subject'), field('Message'), list('Attachment', FILES),
    button('Send', (x) => { x.s.sent.push(letter(x)); empty(x); x.show('inbox'); }), button('Save as draft', (x) => { x.s.drafts.push(letter(x)); empty(x); x.show('inbox'); }), button('Discard', (x) => { empty(x); x.show('inbox'); }),
  ], keys: { 'ctrl+enter': (x) => press(x, 'Send'), 'alt+s': (x) => press(x, 'Send'), 'ctrl+s': (x) => press(x, 'Save as draft') },
});
/** What a shortcut of the real program does here. */
const press = (d, name) => d.now().items.find((i) => i[1] === name)?.[2].does(d);
const folder = (name, list) => (list.length ? `\n${name}: ${list.map((m) => `“${m.subject}” to ${m.to}`).join(', ')}` : '');
const letter = (d) => ({ to: v(d, 'compose', 'To'), cc: v(d, 'compose', 'Cc'), subject: v(d, 'compose', 'Subject'), text: v(d, 'compose', 'Message'), file: v(d, 'compose', 'Attachment').replace(NONE, '') });
const empty = (d) => { for (const n of ['To', 'Cc', 'Subject', 'Message', 'Attachment']) d.values[`compose/${n}`] = ''; };
const compose = (d, given = {}) => { empty(d); for (const [k, x] of Object.entries(given)) d.values[`compose/${k}`] = x; d.show('compose'); };
const appointment = (d, key) => { const [title, day, time] = d.s.appts[key] || ['', 'Monday', '']; Object.assign(d.values, { 'appt/Appointment': title, 'appt/Day': day, 'appt/Time': time, 'appt/Reminder': !!d.s.reminders[key] }); d.s.open = key; d.show('appt'); };

const screens = {
  report: doc('report', 1, 'Quarterly report'), speech: doc('speech', 2, 'Speech'),
  print: (d) => ({ box: true, title: 'Print', text: `Print ${d.s.printing === 'speech' ? 'Speech' : 'Quarterly report'}`, items: [field('Copies'), check('Double sided'), button('Print now', (x) => { x.s.printed.push({ what: x.s.printing, copies: v(x, 'print', 'Copies') || '1', double: !!x.values['print/Double sided'] }); x.close(); }), button('Cancel', (x) => x.close())] }),
  inbox: (d) => ({ title: 'Inbox - Outlook', exe: 'outlook', id: 3, text: `Inbox${folder('Sent Items', d.s.sent)}${folder('Drafts', d.s.drafts)}`, items: [button('New mail', (x) => compose(x)), ...Object.entries(MAILS).filter(([k]) => !d.s.gone.includes(k)).map(([k, [name]]) => row(`${name}${d.s.flagged.includes(k) ? ' (flagged)' : ''}`, (x) => { x.s.reading = k; x.show('mail'); }))], keys: { 'ctrl+n': (x) => compose(x), 'ctrl+shift+m': (x) => compose(x) } }),
  mail: (d) => { const k = d.s.reading || 'ann', [name, text] = MAILS[k], from = name.split(':')[0]; return { title: `${name.split(': ')[1]} - Outlook`, exe: 'outlook', id: 3, text: `${text}${d.s.flagged.includes(k) ? '\nFollow up: flagged today' : ''}`, items: [button('Reply', (x) => compose(x, { To: from, Subject: `Re: ${name.split(': ')[1]}` })), button('Forward', (x) => compose(x, { Subject: `Fw: ${name.split(': ')[1]}`, Message: `\n${text}` })), button('Flag', (x) => x.s.flagged.push(k)), button('Archive', (x) => { x.s.gone.push(k); x.s.archived.push(k); x.show('inbox'); }), button('Delete', (x) => { x.s.gone.push(k); x.s.deleted.push(k); x.show('inbox'); }), button('Back to inbox', (x) => x.show('inbox'))], keys: { 'ctrl+r': (x) => press(x, 'Reply'), 'ctrl+f': (x) => press(x, 'Forward'), insert: (x) => press(x, 'Flag'), 'ctrl+shift+g': (x) => press(x, 'Flag'), delete: (x) => press(x, 'Delete'), 'ctrl+d': (x) => press(x, 'Delete'), backspace: (x) => press(x, 'Archive'), 'ctrl+n': (x) => compose(x), esc: (x) => x.show('inbox') } }; },
  compose: mailForm,
  table: () => ({ title: 'Sales 2026.xlsx - Excel', exe: 'excel', id: 4, text: 'Region and revenue in thousand euros', items: [field('North'), field('South'), field('East'), field('West'), field('Total'), list('Sort by', ['Region', 'Revenue']), list('Chart', [NONE, 'Bar chart', 'Pie chart', 'Line chart']), check('Freeze top row'), button('Save', (d) => (d.s.saved.table = 'yes'))], keys: { 'ctrl+s': (d) => (d.s.saved.table = 'yes') } }),
  calendar: (d) => ({ title: 'Calendar - Outlook', exe: 'olkcal', id: 5, text: 'This week', items: [button('New appointment', (x) => appointment(x, `new${Object.keys(x.s.appts).length}`)), ...Object.entries(d.s.appts).map(([k, [title, day, time]]) => row(`${title}, ${day} ${time}`, (x) => appointment(x, k)))], keys: { 'ctrl+n': (x) => appointment(x, `new${Object.keys(x.s.appts).length}`), 'ctrl+shift+a': (x) => appointment(x, `new${Object.keys(x.s.appts).length}`) } }),
  appt: () => ({ box: true, title: 'Appointment', text: 'Appointment', items: [field('Appointment'), list('Day', DAYS), field('Time'), check('Reminder'), button('Save appointment', (d) => { d.s.appts[d.s.open] = [v(d, 'appt', 'Appointment'), v(d, 'appt', 'Day'), v(d, 'appt', 'Time')]; d.s.reminders[d.s.open] = !!d.values['appt/Reminder']; d.close(); }), button('Delete appointment', (d) => { delete d.s.appts[d.s.open]; d.close(); }), button('Cancel', (d) => d.close())] }),
  shop: (d) => ({ title: 'Lamps - Homeshop', exe: 'chrome', id: 6, url: 'homeshop.example/lamps', text: `Lamps\nBasket: ${d.s.basket.length} items`, items: [...Object.entries(LAMPS).map(([k, [name, price]]) => ['link', `${name}, ${price} euros`, { does: (x) => { x.s.lamp = k; x.show('lamp'); } }]), button('Basket', (x) => x.show('basket'))] }),
  lamp: (d) => { const [name, price] = LAMPS[d.s.lamp || 'nordic']; return { title: `${name} - Homeshop`, exe: 'chrome', id: 6, url: `homeshop.example/${d.s.lamp}`, text: `${name}\n${price} euros\nBasket: ${d.s.basket.length} items`, items: [list('Colour', ['white', 'black', 'red']), field('Quantity'), button('Add to basket', (x) => x.s.basket.push({ lamp: x.s.lamp, colour: v(x, 'lamp', 'Colour'), n: v(x, 'lamp', 'Quantity') || '1' })), button('Back to lamps', (x) => x.show('shop')), button('Basket', (x) => x.show('basket'))] }; },
  basket: (d) => ({ title: 'Basket - Homeshop', exe: 'chrome', id: 6, url: 'homeshop.example/basket', text: `Your basket\n${d.s.basket.map((b) => `${b.n} x ${LAMPS[b.lamp][0]} ${b.colour}`).join('\n') || 'It is empty.'}`, items: [...d.s.basket.map((b, i) => button(`Remove ${LAMPS[b.lamp][0]}`, (x) => x.s.basket.splice(i, 1))), button('Order now', (x) => (x.s.ordered = true)), button('Back to lamps', (x) => x.show('shop'))] }),
  player: (d) => ({ title: 'Tunes', exe: 'tunes', id: 7, text: d.s.playing ? `Playing: ${v(d, 'player', 'Playlist')}` : 'Paused', items: [list('Playlist', ['Calm piano', 'Running', 'Party']), check('Shuffle'), check('Repeat'), field('Player volume'), button('Play', (x) => (x.s.playing = true)), button('Pause', (x) => (x.s.playing = false))] }),
  settings: () => ({ title: 'Settings', exe: 'systemsettings', id: 8, text: 'Display and sound', items: [check('Dark mode'), check('Night light'), check('Bluetooth'), check('Notifications'), field('Brightness')] }),
  folder: (d) => ({ title: 'Papers - File Explorer', exe: 'explorer', id: 9, text: `Papers\nOpen a paper to rename it, to move it to the archive or to delete it.${d.s.moved.length ? `\nIn the archive: ${d.s.moved.map((k) => PAPERS[k]).join(', ')}` : ''}`, items: Object.entries(d.s.files).map(([k, f]) => row(f, (x) => { x.s.file = k; x.values['file/File name'] = x.s.files[k]; x.show('file'); })) }),
  file: (d) => ({ box: true, title: d.s.files[d.s.file] || 'File', text: d.s.files[d.s.file] || '', items: [field('File name'), button('Rename', (x) => { x.s.files[x.s.file] = v(x, 'file', 'File name'); x.close(); }), button('Move to Archive', (x) => { x.s.moved.push(x.s.file); delete x.s.files[x.s.file]; x.close(); }), button('Delete file', (x) => { x.s.binned.push(x.s.file); delete x.s.files[x.s.file]; x.close(); }), button('Close', (x) => x.close())] }),
};
// The cursor stands where it stands in the real ones when a form opens, and tab goes on from there.
const FIRST = { compose: (d) => (v(d, 'compose', 'To') ? 'Message' : 'To'), appt: () => 'Appointment', file: () => 'File name', print: () => 'Copies' };
const stand = (d, name) => { d.focus = d.spots().find((i) => i.name === name && (!d.top || i.front)) || null; d.all = d.top === 'file' || d.top === 'print'; };
const onward = (step) => (d) => { const all = d.spots().filter((i) => (i.kind === 'field' || i.kind === 'list') && (!d.top || i.front)), at = all.findIndex((i) => i.name === d.focus?.name); if (all.length) stand(d, all[(at + step + all.length) % all.length].name); };
const BOXES = { print: { enter: 'Print now', esc: 'Cancel' }, appt: { enter: 'Save appointment', esc: 'Cancel', 'alt+s': 'Save appointment', 'ctrl+s': 'Save appointment' }, file: { enter: 'Rename', esc: 'Close', delete: 'Delete file' } };
for (const [name, make] of Object.entries(screens)) {
  screens[name] = (d) => {
    const p = make(d), box = Object.fromEntries(Object.entries(BOXES[name] || {}).map(([k, label]) => [k, (x) => p.items.find((i) => i[1] === label)?.[2].does(x)]));
    return { ...p, keys: { tab: onward(1), 'shift+tab': onward(-1), ...box, ...p.keys } };
  };
}
const START = {
  'report/Title': 'Quarterly report', 'report/Introduction': 'This is teh report for the third quarter.', 'report/Summary': 'Sales went up by four percent.', 'report/Author': 'M. Linden', 'report/Font': 'Calibri', 'report/Font size': '11',
  'speech/Title': 'Speech', 'speech/Introduction': 'Dear friends, it is good to see you all.', 'speech/Summary': 'Thank you, and good night.', 'speech/Author': 'M. Linden', 'speech/Font': 'Calibri', 'speech/Font size': '11',
  'table/North': '120', 'table/South': '95', 'table/East': '143', 'table/West': '88', 'table/Total': '446', 'table/Sort by': 'Region', 'table/Chart': NONE,
  'player/Playlist': 'Party', 'player/Player volume': '60', 'settings/Notifications': true, 'settings/Bluetooth': true, 'settings/Brightness': '80', 'compose/Attachment': NONE, 'lamp/Colour': 'white', 'lamp/Quantity': '1', 'print/Copies': '1',
};
const state = () => ({ saved: {}, pdf: {}, printed: [], sent: [], drafts: [], gone: [], flagged: [], archived: [], deleted: [], appts: structuredClone(APPTS), reminders: {}, basket: [], playing: true, files: { ...PAPERS }, moved: [], binned: [] });
const APPS = { word: 'report', outlook: 'inbox', mail: 'inbox', excel: 'table', calendar: 'calendar', chrome: 'shop', tunes: 'player', settings: 'settings', 'file explorer': 'folder' };

/** @returns the task for desktop(): every program is open, `front` stands before the others */
const programs = (front) => ({ name: 'a day', start: front, state: state(), screens, apps: APPS, shown: (d, name) => FIRST[name] && d.spots && stand(d, FIRST[name](d)) });
/** After desktop(): what stands in the programs, and all their windows. */
function furnish(d, front) {
  Object.assign(d.values, START);
  for (const at of ['folder', 'settings', 'player', 'shop', 'calendar', 'table', 'inbox', 'speech', 'report', front]) d.show(at);
  Object.assign(d, { acts: [], went: [], twice: [] });
  return d;
}
module.exports = { programs, furnish, v };
