'use strict';
// Ten more things to show Bob, for test/master-bench.js --set blind. Written by somebody who has not read how he
// learns, so that they say what a lesson is worth for jobs that nobody had in mind. Same shape as master-unseen.js, and:
//
// truth   what a sensible person would say after watching once: `changes` is what is another one each time, with a plain
//         name for it, `stays` what is always the same. A value may be a part of a longer text that was typed ("Ottawa"
//         in "Packing for Ottawa"). `today` is a date that is always that of the day.
// asks    how somebody would ask for it again, with the new value for each shown one that the sentence gives. What it
//         leaves out is not in `values`. Dates and times are spoken, and written there as the form wants them.
//
// Once Bob is changed because of these they are no longer blind: write new ones then.
const fs = require('node:fs');
const path = require('node:path');

const has = (...parts) => (b) => parts.every((p) => b.toString('utf8').includes(p));
// A text that Bob writes without a window gets the line ends of Windows there, as Notepad gives them.
const exactly = (text) => (b) => b.toString('utf8').replace(/\r\n/g, '\n') === text;
const front = (name) => (d) => d.front?.app.name === name;
const page = (at) => (d) => front('Google Chrome')(d) && d.front.state.page === at;
const doc = (file) => (d) => !d.front?.owner && path.basename(d.front?.state.file || '') === file;
const setting = (name) => (d) => front('Settings')(d) && d.front.state.page === name;
const always = () => true;

const packing = (v) => `Packing for ${v.city}\nPassport\nCharger\n${v.extra}`;
const boxes = (v) => `Please send ${v.n} boxes of ${v.what}.`;
const figures = (a, b, c, day) => `Figure\tThis week\nVisitors\t${a}\nCalls\t${b}\nOrders\t${c}\nUpdated\t${day}`;

module.exports = [
  {
    name: 'room booking', kind: 'a form with a choice, a date and a tick', shown: { what: 'Team lunch', date: '01/14/2027', room: 'Garden room' }, other: { what: 'Staff training', date: '02/03/2027', room: 'Green room' },
    files: () => ({}), start: (d) => d.browse('rooms.example.com/book'),
    async show(h, v) {
      await h.click('Purpose'); await h.type(v.what); await h.key('tab'); await h.type(v.date);
      await h.click('Room'); await h.click(v.room);
      await h.click('Coffee'); await h.click('Book room');
    },
    changes: (v) => [v.what, v.date, v.room], say: (v) => `with purpose ${v.what}, date ${v.date}, room ${v.room}`, ask: (v) => [[/coffee/i, 'yes'], [/date|when|\d\/\d/i, v.date], [/purpose|what for|team lunch/i, v.what], [/room/i, v.room], [/./, v.what]],
    renamed: { 'Book room': 'Reserve', Purpose: 'Occasion' }, surprise: { exe: 'chrome', kind: 'cookie' },
    way: (v) => [[always, ['open https://rooms.example.com/book', 'expect Purpose']], [page('rooms.example.com/book'), [`set Purpose: ${v.what}`, `set Date: ${v.date}`, `set Room: ${v.room}`, 'set Coffee: on', 'press Book room']]],
    goal: (v) => ({ submitted: [{ form: 'room', Purpose: v.what, Date: v.date, Room: v.room, Coffee: true }] }),
    truth: { changes: { 'Team lunch': 'purpose', '01/14/2027': 'date', 'Garden room': 'room' }, stays: ['Coffee'] },
    asks: [
      { say: 'do the room booking for a board meeting on January 28th 2027, in the blue room', values: { 'Team lunch': 'board meeting', '01/14/2027': '01/28/2027', 'Garden room': 'Blue room' } },
      { say: 'book me a room again, the green one this time, 02/09/2027, it’s for job interviews', values: { 'Team lunch': 'job interviews', '01/14/2027': '02/09/2027', 'Garden room': 'Green room' } },
      { say: 'we’re having a farewell party on the fifth of March 2027, can you get us the blue room for that?', values: { 'Team lunch': 'farewell party', '01/14/2027': '03/05/2027', 'Garden room': 'Blue room' } },
    ],
  },
  {
    name: 'packing list', kind: 'a note of several lines, with a slip', shown: { city: 'Ottawa', extra: 'Umbrella' }, other: { city: 'Halifax', extra: 'Swimsuit' },
    files: () => ({}), start: (d) => d.start('Notepad'),
    async show(h, v) {
      await h.click('page');
      await h.type(`Packing for ${v.city}`); await h.key('enter');
      await h.type('Pasport'); for (let i = 0; i < 4; i++) await h.key('backspace');
      await h.type('sport'); await h.key('enter'); await h.type('Charger'); await h.key('enter'); await h.type(v.extra);
      await h.key('ctrl+s'); await h.type(`Packing ${v.city}`); await h.key('enter');
    },
    changes: (v) => [v.city, v.extra, `Packing for ${v.city}`, `Packing ${v.city}`, packing(v)], say: (v) => `for ${v.city} with ${v.extra}`, ask: (v) => [[/file name|packing ottawa/i, `Packing ${v.city}`], [/umbrella/i, v.extra], [/./, v.city]],
    renamed: (k) => k.GERMAN, surprise: { exe: 'notepad', kind: 'tip' },
    way: (v) => {
      const typed = `type ${packing(v).replaceAll('\n', '\\n')}`, name = [`set "File name:": Packing ${v.city}`, 'press Save'];
      return [[always, ['open Notepad', 'expect Text editor']], [front('Notepad'), ['key ctrl+a', typed, 'key ctrl+s', 'expect Save As']], [front('Save As'), name], [(d) => front('Notepad')(d) && d.front.state.text === packing(v), ['key ctrl+s', 'expect Save As', ...name]]];
    },
    goal: (v) => ({ files: { [`Documents/Packing ${v.city}.txt`]: exactly(packing(v)) } }),
    truth: { changes: { Ottawa: 'city', Umbrella: 'extra thing to pack' }, stays: ['Passport', 'Charger'] },
    asks: [
      { say: 'make my packing list for Montreal, with a raincoat', values: { Ottawa: 'Montreal', Umbrella: 'raincoat' } },
      { say: 'I need a packing list again, going to Vancouver, and put hiking boots on it', values: { Ottawa: 'Vancouver', Umbrella: 'hiking boots' } },
      { say: 'so I’m off to Calgary next week, write down what I have to take, and don’t let me forget the scarf', values: { Ottawa: 'Calgary', Umbrella: 'scarf' } },
    ],
  },
  {
    name: 'weekly figures', kind: 'cells of a sheet written over, with a slip', shown: { visitors: '120', calls: '34', orders: '9' }, other: { visitors: '87', calls: '52', orders: '14' },
    files: () => ({ 'Documents/Weekly.xlsx': figures(98, 41, 12, '12/15/2026') }), start: (d) => d.start(d.at('Documents/Weekly.xlsx')),
    async show(h, v) {
      await h.click('B2'); await h.type(v.visitors); await h.key('down');
      await h.type('43'); await h.key('esc'); await h.type(v.calls); await h.key('down');
      await h.type(v.orders); await h.key('down');
      await h.type(v.today); await h.key('enter'); await h.key('ctrl+s');
    },
    changes: (v) => [v.visitors, v.calls, v.orders], say: (v) => `with visitors ${v.visitors}, calls ${v.calls}, orders ${v.orders}`, ask: (v) => [[/visitors|\bB2\b|\b120\b/i, v.visitors], [/calls|\bB3\b|\b34\b/i, v.calls], [/orders|\bB4\b|\b9\b/i, v.orders], [/./, v.visitors]],
    renamed: { File: 'Datei', Save: 'Speichern' }, surprise: { exe: 'excel', kind: 'update' },
    way: (v) => [[always, ['file Weekly.xlsx', 'expect Weekly']], [doc('Weekly.xlsx'), ['cell B2', `type ${v.visitors}`, 'cell B3', `type ${v.calls}`, 'cell B4', `type ${v.orders}`, 'cell B5', `type ${v.today}\\n`, 'key ctrl+s']]],
    goal: (v) => ({ files: { 'Documents/Weekly.xlsx': exactly(figures(v.visitors, v.calls, v.orders, v.today)) } }),
    truth: { changes: { 120: 'visitors', 34: 'calls', 9: 'orders' }, stays: [], today: ['12/22/2026'] },
    asks: [
      { say: 'do my weekly figures, visitors 143, calls 28, orders 17', values: { 120: '143', 34: '28', 9: '17' } },
      { say: 'put this week’s numbers in, we had 76 visitors, 19 calls and 5 orders', values: { 120: '76', 34: '19', 9: '5' } },
      { say: 'okay so 11 orders came in this week, the phone rang 60 times and 205 people stopped by, can you update the sheet', values: { 120: '205', 34: '60', 9: '11' } },
    ],
  },
  {
    name: 'supply mail', kind: 'a mail whose sentence changes, after a detour', shown: { n: '20', what: 'paper' }, other: { n: '6', what: 'envelopes' },
    files: () => ({}), start: (d) => d.start('Outlook'),
    async show(h, v) {
      await h.click('Drafts'); await h.click('Inbox');
      await h.click('New mail'); await h.type('orders@example.com'); await h.key('tab'); await h.type('Order for the office'); await h.key('tab');
      await h.type(boxes(v)); await h.click('Send');
    },
    changes: (v) => [v.n, v.what, boxes(v)], say: (v) => `with ${v.n} boxes of ${v.what}`, ask: (v) => [[/please send|message|body|text/i, boxes(v)], [/how many|number|quantity|\b20\b/i, v.n], [/./, v.what]],
    renamed: { Send: 'Send now', 'New mail': 'New message' }, surprise: { exe: 'outlook', kind: 'update' },
    way: (v) => {
      const head = ['set To: orders@example.com', 'set Subject: Order for the office'];
      return [[always, ['open Outlook', 'expect Inbox']], [front('Outlook'), ['press New mail', 'expect Subject']], [front('Message'), [...head, 'key tab', 'key ctrl+a', `type ${boxes(v)}`, 'press Send']], [(d) => front('Message')(d) && d.front.state.body === boxes(v), [...head, 'press Send']]];
    },
    goal: (v) => ({ sent: [{ to: 'orders@example.com', subject: 'Order for the office', body: boxes(v) }] }),
    truth: { changes: { 20: 'number of boxes', paper: 'what to order' }, stays: ['orders@example.com', 'Order for the office'] },
    asks: [
      { say: 'send the supply mail for 15 boxes of pens', values: { 20: '15', paper: 'pens' } },
      { say: 'write to the supplier again, this time it’s 8 boxes of folders', values: { 20: '8', paper: 'folders' } },
      { say: 'we’re running out of staples, get us three more boxes would you', values: { 20: '3', paper: 'staples' } },
    ],
  },
  {
    name: 'invoice copy', kind: 'web portal: found by number, downloaded and renamed', shown: { n: '1042', to: 'Miller December' }, other: { n: '1045', to: 'Carter January' },
    files: () => ({ 'Downloads/ticket.pdf': 'a ticket' }), start: (d) => { d.start(d.at('Downloads')); d.browse('portal.example.com/invoices'); },
    async show(h, v) {
      await h.click('Search invoices'); await h.type(v.n); await h.key('enter'); await h.click('Download');
      await h.taskbar('File Explorer');
      await h.click(`Invoice-${v.n}.pdf`); await h.key('f2'); await h.type(v.to); await h.key('enter');
    },
    changes: (v) => [v.n, v.to, `Invoice-${v.n}`, `Invoice-${v.n}.pdf`, `${v.to}.pdf`], say: (v) => `with number ${v.n}, name ${v.to}`, ask: (v) => [[/miller|new name|call it|rename/i, v.to], [/invoice-|\bfile\b/i, `Invoice-${v.n}.pdf`], [/./, v.n]],
    renamed: { Search: 'Find', Download: 'Get PDF', Rename: 'Umbenennen' }, surprise: { exe: 'explorer', kind: 'tip' },
    way: (v) => {
      const file = [`disk rename Downloads\\Invoice-${v.n}.pdf => ${v.to}`];
      return [[always, ['open https://portal.example.com/invoices', 'expect Search invoices']], [page('portal.example.com/invoices'), [`set Search invoices: ${v.n}`, 'press Search', 'press Download', ...file]], [(d) => fs.existsSync(d.at(`Downloads/Invoice-${v.n}.pdf`)), file]];
    },
    goal: (v) => ({ files: { [`Downloads/${v.to}.pdf`]: has(`Invoice ${v.n}`) } }),
    truth: { changes: { 1042: 'invoice number', 'Miller December': 'new name of the file' }, stays: [] },
    asks: [
      { say: 'do my invoice copy for 1043 and call it Baker December', values: { 1042: '1043', 'Miller December': 'Baker December' } },
      { say: 'get me invoice 1044 from the portal and name the file Baker open', values: { 1042: '1044', 'Miller December': 'Baker open' } },
      { say: 'I need number 1041 as well, that one should be saved as Miller November', values: { 1042: '1041', 'Miller December': 'Miller November' } },
    ],
  },
  {
    name: 'project folder', kind: 'a folder copied from a template and renamed', shown: { name: 'Carter roof' }, other: { name: 'Dana kitchen' },
    files: () => ({ 'Documents/Project template/checklist.txt': 'measure, order, build', 'Documents/Project template/budget.xlsx': 'Item\tCost', 'Documents/Projects/Baker door/checklist.txt': 'all done' }), start: (d) => d.start(d.at('Documents')),
    async show(h, v) {
      await h.click('Project template'); await h.key('ctrl+c'); await h.double('Projects'); await h.key('ctrl+v');
      await h.click('Project template'); await h.click('Rename'); await h.type(v.name); await h.key('enter');
    },
    changes: (v) => [v.name], say: (v) => `for ${v.name}`, ask: (v) => [[/./, v.name]],
    renamed: { Rename: 'Umbenennen', Copy: 'Kopieren', Paste: 'Einfügen' }, surprise: { exe: 'explorer', kind: 'update' },
    way: (v) => {
      const name = `disk rename Documents\\Projects\\Project template => ${v.name}`;
      return [[always, ['disk copy Documents\\Project template => Documents\\Projects', name]], [(d) => fs.existsSync(d.at('Documents/Projects/Project template')), [name]]];
    },
    goal: (v) => ({ files: { [`Documents/Projects/${v.name}/checklist.txt`]: has('measure'), [`Documents/Projects/${v.name}/budget.xlsx`]: has('Cost') } }),
    truth: { changes: { 'Carter roof': 'name of the project' }, stays: ['Project template', 'Projects'] },
    asks: [
      { say: 'make a project folder for Miller garage', values: { 'Carter roof': 'Miller garage' } },
      { say: 'new project folder please, it’s called Baker windows', values: { 'Carter roof': 'Baker windows' } },
      { say: 'Miller fence is starting on Monday, set up the usual stuff for it', values: { 'Carter roof': 'Miller fence' } },
    ],
  },
  {
    name: 'website picture', kind: 'a picture picked and exported, cancelled once', shown: { file: 'garden.png', to: 'Garden web' }, other: { file: 'harbor.png', to: 'Harbor web' },
    files: (k) => ({ 'Pictures/garden.png': k.picture('png', 2048, 1024), 'Pictures/harbor.png': k.picture('png', 2048, 1024), 'Pictures/market.png': k.picture('png', 2048, 1024) }), start: (d) => d.start(d.at('Pictures')),
    async show(h, v) {
      await h.double(v.file);
      await h.click('File'); await h.click('Export…'); await h.click('Cancel');
      await h.click('File'); await h.click('Export…');
      await h.key('ctrl+a'); await h.type(v.to);
      await h.click('Width'); await h.key('ctrl+a'); await h.type('1024');
      await h.click('Export');
    },
    changes: (v) => [v.file, v.to], say: (v) => `with ${v.file} as ${v.to}`, ask: (v) => [[/garden web|file name|save it|call it/i, v.to], [/width/i, '1024'], [/./, v.file]],
    renamed: { File: 'Datei', 'Export…': 'Save picture as…', Export: 'Save picture' }, surprise: { exe: 'paintly', kind: 'tip' },
    way: (v) => [[always, [`file ${v.file}`, 'expect Canvas']], [doc(v.file), ['press File', 'press Export…', 'expect File name']], [front('Export'), [`set File name: ${v.to}`, 'set Width: 1024', 'press Export']]],
    goal: (v, k) => ({ files: { [`Pictures/${v.to}.jpg`]: (b, at) => { const m = k.measure(at); return m.kind === 'jpg' && m.w === 1024 && m.h === 512; } } }),
    truth: { changes: { 'garden.png': 'picture', 'Garden web': 'new file name' }, stays: ['1024'] },
    asks: [
      { say: 'do my website picture with market.png, name it Market web', values: { 'garden.png': 'market.png', 'Garden web': 'Market web' } },
      { say: 'same thing with the harbor picture, and call that Harbor small', values: { 'garden.png': 'harbor.png', 'Garden web': 'Harbor small' } },
      { say: 'can you get the market one ready for the site too, Market front page would be a good name', values: { 'garden.png': 'market.png', 'Garden web': 'Market front page' } },
    ],
  },
  {
    name: 'sound for calls', kind: 'Windows settings: a switch and a choice', shown: { out: 'Headphones' }, other: { out: 'Monitor', on: true }, // the other time Bluetooth is on already, and has to stay so
    files: () => ({}), start: (d, v) => { d.settings.Bluetooth = !!v.on; d.settings.Output = 'Speakers'; d.start('Settings'); },
    async show(h, v) {
      await h.click('Bluetooth & devices'); await h.click('turn:Bluetooth');
      await h.click('System'); await h.click('Sound'); await h.click('Output device'); await h.click(v.out);
    },
    changes: (v) => [v.out], say: (v) => `with ${v.out}`, ask: (v) => [[/bluetooth/i, 'on'], [/./, v.out]],
    renamed: { 'Output device': 'Play sound through', Bluetooth: 'Bluetooth radio' }, surprise: { exe: 'systemsettings', kind: 'tip' },
    way: (v) => {
      const sound = ['open ms-settings:sound', 'expect Output device'], pick = `set Output device: ${v.out}`;
      return [[always, ['open ms-settings:bluetooth', 'expect Bluetooth']], [(d) => setting('Bluetooth & devices')(d) && !d.settings.Bluetooth, ['press Bluetooth', ...sound]], [(d) => setting('Sound')(d) && d.settings.Bluetooth, [pick]], [(d) => !setting('Sound')(d) && d.settings.Bluetooth, [...sound, pick]]];
    },
    goal: (v) => ({ settings: { 'Night light': false, Bluetooth: true, Output: v.out } }),
    truth: { changes: { Headphones: 'where the sound comes out' }, stays: ['Bluetooth'] },
    asks: [
      { say: 'set the sound for calls to the monitor', values: { Headphones: 'Monitor' } },
      { say: 'sound for calls please, but on the speakers', values: { Headphones: 'Speakers' } },
      { say: 'I’ve got a call in a minute and I want to hear them through the monitor', values: { Headphones: 'Monitor' } },
    ],
  },
  {
    name: 'course certificate', kind: 'a template filled in and saved as PDF, with a slip', shown: { who: 'Dana Miller', course: 'First aid' }, other: { who: 'Sam Baker', course: 'Fire safety' },
    files: () => ({ 'Documents/Certificate.docx': 'This is to certify that [Name]\nhas taken part in: [Course]' }), start: (d) => d.start(d.at('Documents')),
    async show(h, v) {
      await h.double('Certificate.docx'); await h.key('ctrl+h');
      await h.type('[Name]'); await h.key('tab'); await h.type('Dana Mlier'); await h.key('ctrl+a'); await h.type(v.who); await h.click('Replace All');
      await h.click('Find what:'); await h.key('ctrl+a'); await h.type('[Course]'); await h.key('tab'); await h.type(v.course); await h.click('Replace All'); await h.click('Close');
      await h.click('File'); await h.click('Save as…'); await h.type(`Certificate ${v.who}`);
      await h.click('Save as type:'); await h.click('PDF (*.pdf)'); await h.click('Save');
    },
    changes: (v) => [v.who, v.course, `Certificate ${v.who}`], say: (v) => `for ${v.who} with course ${v.course}`, ask: (v) => [[/certificate\.docx/i, 'Certificate.docx'], [/file name|certificate dana/i, `Certificate ${v.who}`], [/course|first aid/i, v.course], [/./, v.who]],
    renamed: (k) => ({ ...k.GERMAN, 'Replace All': 'Alle ersetzen' }), surprise: { exe: 'winword', kind: 'update' },
    way: (v) => {
      const save = [`set "File name:": Certificate ${v.who}`, 'set "Save as type:": PDF (*.pdf)', 'press Save'], shut = ['key esc', 'key f12', 'expect Save As', ...save];
      const name = ['set "Find what:": [Name]', `set "Replace with:": ${v.who}`, 'press Replace All'], course = ['set "Find what:": [Course]', `set "Replace with:": ${v.course}`, 'press Replace All'];
      const text = (d) => (d.front?.owner || d.front)?.state.text || '';
      return [[always, ['file Certificate.docx', 'expect Page 1 content']], [doc('Certificate.docx'), ['key ctrl+h', 'expect Find what:']], [front('Replace'), [...name, ...course, ...shut]],
        [(d) => front('Replace')(d) && !text(d).includes('[Name]'), [...course, ...shut]], [(d) => doc('Certificate.docx')(d) && !/\[(?:Name|Course)\]/.test(text(d)), ['key f12', 'expect Save As', ...save]], [front('Save As'), save]];
    },
    goal: (v) => ({ files: { [`Documents/Certificate ${v.who}.pdf`]: exactly(`This is to certify that ${v.who}\nhas taken part in: ${v.course}`) } }),
    truth: { changes: { 'Dana Miller': 'name', 'First aid': 'course' }, stays: ['Certificate.docx', '[Name]', '[Course]', 'PDF (*.pdf)'] },
    asks: [
      { say: 'make a course certificate for Kim Carter, course Basic welding', values: { 'Dana Miller': 'Kim Carter', 'First aid': 'Basic welding' } },
      { say: 'another certificate, this one’s for Robin Baker, she did Night photography', values: { 'Dana Miller': 'Robin Baker', 'First aid': 'Night photography' } },
      { say: 'Lee Miller finished Forklift driving yesterday, he needs his paper for it', values: { 'Dana Miller': 'Lee Miller', 'First aid': 'Forklift driving' } },
    ],
  },
  {
    name: 'piano lesson', kind: 'a calendar entry sent off too early, then completed', shown: { date: '01/13/2027', time: '16:00' }, other: { date: '01/20/2027', time: '17:30' },
    files: () => ({}), start: (d) => d.browse('calendar.example.com'),
    async show(h, v) {
      await h.click('New event'); await h.click('Title'); await h.type('Piano lesson'); await h.key('tab'); await h.type(v.date);
      await h.click('Save'); // the page wants the time as well
      await h.click('Start time'); await h.type(v.time); await h.click('Save');
    },
    changes: (v) => [v.date, v.time], say: (v) => `with date ${v.date}, start time ${v.time}`, ask: (v) => [[/time|16:00/i, v.time], [/title/i, 'Piano lesson'], [/./, v.date]],
    renamed: { Save: 'Done', 'New event': 'Create', Date: 'Day' }, surprise: { exe: 'chrome', kind: 'cookie' },
    way: (v) => [[always, ['open https://calendar.example.com/new', 'expect Title']], [page('calendar.example.com'), ['press New event', 'expect Start time']], [page('calendar.example.com/new'), ['set Title: Piano lesson', `set Date: ${v.date}`, `set Start time: ${v.time}`, 'press Save']]],
    goal: (v) => ({ submitted: [{ form: 'event', Title: 'Piano lesson', Date: v.date, 'Start time': v.time }] }),
    truth: { changes: { '01/13/2027': 'date', '16:00': 'start time' }, stays: ['Piano lesson'] },
    asks: [
      { say: 'add my piano lesson on 02/10/2027 at 15:00', values: { '01/13/2027': '02/10/2027', '16:00': '15:00' } },
      { say: 'piano’s on January 27th 2027 this time, at 5 pm', values: { '01/13/2027': '01/27/2027', '16:00': '17:00' } },
      { say: 'the teacher wants to see me on the third of February 2027 at half past four in the afternoon, put that in', values: { '01/13/2027': '02/03/2027', '16:00': '16:30' } },
    ],
  },
];
