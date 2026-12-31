'use strict';
// A second ten things to show Bob, for test/master-bench.js --set blind2. Written after the first ten had been used to
// better him, by somebody who has read neither how he learns nor how he did. Same shape as demos.js, which says what
// `truth` and `asks` are. Most go through two programs, and in each the user's hand slips the way hands do.
//
// Once Bob is changed because of these they are no longer blind either: write new ones then.
const fs = require('node:fs');
const path = require('node:path');

const has = (...parts) => (b) => parts.every((p) => b.toString('utf8').includes(p));
// A text that Bob writes without a window gets the line ends of Windows there, as Notepad gives them.
const exactly = (text) => (b) => b.toString('utf8').replace(/\r\n/g, '\n') === text;
const front = (name) => (d) => d.front?.app.name === name;
const page = (at) => (d) => front('Google Chrome')(d) && d.front.state.page === at;
const doc = (file) => (d) => !d.front?.owner && path.basename(d.front?.state.file || '') === file;
const setting = (name) => (d) => front('Settings')(d) && d.front.state.page === name;
const there = (file) => (d) => fs.existsSync(d.at(file));
const always = () => true;
const typed = (text) => `type ${text.replaceAll('\n', '\\n')}`;

const meeting = (v) => `We meet on ${v.date} and talk about ${v.book}.`;
const unpaid = (v) => `Invoice ${v.n} is still open. Please let us know when it will be paid.`;
const hours = (v) => `Week\t${v.week}\nHours\t${v.hours}\nKilometers\t${v.km}`;
/** What the model does to send a mail, from any window. A new one is typed through from the address on, where the keyboard is at first. */
const mailing = (to, subject, body, ready = always) => {
  const head = [`set To: ${to}`, `set Subject: ${subject}`], empty = (d) => !d.front.state.to && !d.front.state.subject && !d.front.state.body;
  return [
    [ready, ['open Outlook', 'expect Inbox']], [(d) => ready(d) && front('Outlook')(d), ['press New mail', 'expect Subject']],
    [(d) => front('Message')(d) && empty(d), [`type ${to}\\t${subject}\\t${body.replaceAll('\n', '\\n')}`, 'press Send']],
    [(d) => front('Message')(d) && !empty(d), [...head, 'key tab', 'key ctrl+a', typed(body), 'press Send']],
    [(d) => front('Message')(d) && d.front.state.body === body, [...head, 'press Send']],
  ];
};

module.exports = [
  {
    name: 'shopping mail', kind: 'a note copied into a mail, past a wrong window', shown: { to: 'sam@example.com', list: 'Milk\nBread\nApples' }, other: { to: 'robin@example.com', list: 'Rice\nTomatoes\nSoap\nTea' },
    files: () => ({ 'Documents/Shopping.txt': 'Milk\nBread\nApples' }), grown: { 'Documents/Shopping.txt': 'Rice\nTomatoes\nSoap\nTea' }, // another week, another list
    start: (d) => d.start(d.at('Documents/Shopping.txt')),
    async show(h, v) {
      await h.click('page'); await h.key('ctrl+a'); await h.key('ctrl+c');
      await h.taskbar('File Explorer'); await h.taskbar('Outlook'); // the wrong one first
      await h.click('New mail'); await h.type(v.to); await h.key('tab'); await h.type('Shopping list');
      await h.click('Message body'); await h.key('ctrl+v'); await h.click('Send');
    },
    changes: (v) => [v.to, v.list], say: (v) => `to ${v.to}`, ask: (v) => [[/milk|message|body|text/i, v.list], [/subject/i, 'Shopping list'], [/./, v.to]],
    renamed: { Send: 'Send now', 'New mail': 'New message' }, surprise: { exe: 'outlook', kind: 'tip' },
    way: (v, was) => mailing(v.to, 'Shopping list', was['Documents/Shopping.txt'].toString()),
    goal: (v, k, was) => ({ sent: [{ to: v.to, subject: 'Shopping list', body: was['Documents/Shopping.txt'].toString() }] }),
    truth: { changes: { 'sam@example.com': 'who gets the list', 'Milk\nBread\nApples': 'what the note says that day' }, stays: ['Shopping list'] },
    asks: [
      { say: 'send the shopping mail to dana@example.com', values: { 'sam@example.com': 'dana@example.com' } },
      { say: 'can you mail the shopping list again, kim@example.com is going to the store today', values: { 'sam@example.com': 'kim@example.com' } },
      { say: 'this time lee@example.com does the groceries, let him know what we need', values: { 'sam@example.com': 'lee@example.com' } },
    ],
  },
  {
    name: 'repair ticket', kind: 'a web form with a room code and a choice, a typo corrected', shown: { what: 'Printer jammed', room: 'B12', how: 'High' }, other: { what: 'Heating too cold', room: 'C04', how: 'Low' },
    files: () => ({}), start: (d) => d.browse('help.example.com/new'),
    async show(h, v) {
      await h.click('Subject'); await h.type('Pritner jam'); await h.key('ctrl+a'); await h.type(v.what);
      await h.key('tab'); await h.type(v.room);
      await h.click('Priority'); await h.click(v.how); await h.click('Send ticket');
    },
    changes: (v) => [v.what, v.room, v.how], say: (v) => `with subject ${v.what}, room ${v.room}, priority ${v.how}`, ask: (v) => [[/priority|urgent|\bhigh\b/i, v.how], [/room|b12/i, v.room], [/./, v.what]],
    renamed: { 'Send ticket': 'Report it', Subject: 'Problem' }, surprise: { exe: 'chrome', kind: 'cookie' },
    way: (v) => [[always, ['open https://help.example.com/new', 'expect Subject']], [page('help.example.com/new'), [`set Subject: ${v.what}`, `set Room: ${v.room}`, `set Priority: ${v.how}`, 'press Send ticket']]],
    goal: (v) => ({ submitted: [{ form: 'ticket', Subject: v.what, Room: v.room, Priority: v.how }] }),
    truth: { changes: { 'Printer jammed': 'what is broken', B12: 'room', High: 'priority' }, stays: [] },
    asks: [
      { say: 'make a repair ticket: door stuck, room A07, low priority', values: { 'Printer jammed': 'door stuck', B12: 'A07', High: 'Low' } },
      { say: 'report something broken again, the subject is lamp flickers, it’s in D21 and the priority is normal', values: { 'Printer jammed': 'lamp flickers', B12: 'D21', High: 'Normal' } },
      { say: 'there’s a window broken in C15, please tell the repair people, it’s high priority', values: { 'Printer jammed': 'window broken', B12: 'C15', High: 'High' } },
    ],
  },
  {
    name: 'meter reading', kind: 'a row added to a sheet, one cell of it written over', shown: { power: '41052', water: '518.7' }, other: { power: '41390', water: '524.1' },
    files: () => ({ 'Documents/Meters.xlsx': 'Date\tElectricity\tWater\n11/22/2026\t40718\t512.4' }), grown: { 'Documents/Meters.xlsx': 'Date\tElectricity\tWater\n11/22/2026\t40718\t512.4\n12/22/2026\t41052\t518.7' }, // the next one comes below
    start: (d) => d.start(d.at('Documents/Meters.xlsx')),
    async show(h, v) {
      await h.click('A3'); await h.type(v.today); await h.key('tab'); await h.type('41025'); await h.key('tab'); await h.type(v.water); await h.key('enter');
      await h.click('B3'); await h.type(v.power); await h.key('enter'); // two digits were the wrong way round
      await h.key('ctrl+s');
    },
    changes: (v) => [v.power, v.water], say: (v) => `with electricity ${v.power}, water ${v.water}`, ask: (v) => [[/water|\bC\d|518/i, v.water], [/./, v.power]],
    renamed: { File: 'Datei', Save: 'Speichern' }, surprise: { exe: 'excel', kind: 'update' },
    way: (v, was) => {
      const row = was['Documents/Meters.xlsx'].toString().split('\n').length + 1;
      return [[always, ['file Meters.xlsx', 'expect Meters']], [doc('Meters.xlsx'), [`cell A${row}`, `type ${v.today}\\t${v.power}\\t${v.water}\\n`, 'key ctrl+s']]];
    },
    goal: (v, k, was) => ({ files: { 'Documents/Meters.xlsx': exactly(`${was['Documents/Meters.xlsx']}\n${v.today}\t${v.power}\t${v.water}`) } }),
    truth: { changes: { 41052: 'electricity', '518.7': 'water' }, stays: [], today: ['12/22/2026'] },
    asks: [
      { say: 'do the meter reading, electricity 41877, water 530.2', values: { 41052: '41877', '518.7': '530.2' } },
      { say: 'I’ve just been in the basement: 533.9 on the water meter and 42015 for the power, write that down', values: { 41052: '42015', '518.7': '533.9' } },
      { say: 'new readings please, the electric one says 42340 and water is at 541.6', values: { 41052: '42340', '518.7': '541.6' } },
    ],
  },
  {
    name: 'timesheet', kind: 'a blank sheet copied, renamed and filled in, past a wrong folder', shown: { week: '52', hours: '38.5', km: '140' }, other: { week: '53', hours: '31', km: '85' },
    files: () => ({ 'Documents/Timesheet blank.xlsx': 'Week\nHours\nKilometers', 'Documents/Timesheets/Timesheet week 51.xlsx': 'Week\t51\nHours\t40\nKilometers\t122' }), start: (d) => d.start(d.at('Documents')),
    async show(h, v) {
      await h.click('Timesheet blank.xlsx'); await h.key('ctrl+c');
      await h.click('Downloads'); await h.click('Documents'); await h.double('Timesheets'); await h.key('ctrl+v');
      await h.click('Timesheet blank.xlsx'); await h.key('f2'); await h.type(`Timesheet week ${v.week}`); await h.key('enter');
      await h.double(`Timesheet week ${v.week}.xlsx`);
      await h.click('B1'); await h.type(v.week); await h.key('down'); await h.type(v.hours); await h.key('down'); await h.type(v.km); await h.key('enter'); await h.key('ctrl+s');
    },
    changes: (v) => [v.week, v.hours, v.km, `Timesheet week ${v.week}`, `Timesheet week ${v.week}.xlsx`], say: (v) => `with week ${v.week}, hours ${v.hours}, kilometers ${v.km}`,
    ask: (v) => [[/timesheet week|new name|file name/i, `Timesheet week ${v.week}`], [/hours|\bB2\b|38\.5/i, v.hours], [/kilomet|\bB3\b|\b140\b/i, v.km], [/./, v.week]],
    renamed: { Rename: 'Umbenennen', Copy: 'Kopieren', Paste: 'Einfügen' }, surprise: { exe: 'excel', kind: 'tip' },
    way: (v) => {
      const file = `Timesheet week ${v.week}.xlsx`, open = [`file ${file}`, `expect Timesheet week ${v.week}`], name = [`disk rename Documents\\Timesheets\\Timesheet blank.xlsx => Timesheet week ${v.week}`, ...open];
      return [[always, ['disk copy Documents\\Timesheet blank.xlsx => Documents\\Timesheets', ...name]], [there('Documents/Timesheets/Timesheet blank.xlsx'), name], [there(`Documents/Timesheets/${file}`), open],
        [doc(file), ['cell B1', `type ${v.week}`, 'cell B2', `type ${v.hours}`, 'cell B3', `type ${v.km}\\n`, 'key ctrl+s']]];
    },
    goal: (v) => ({ files: { [`Documents/Timesheets/Timesheet week ${v.week}.xlsx`]: exactly(hours(v)) } }),
    truth: { changes: { 52: 'week', '38.5': 'hours', 140: 'kilometers' }, stays: ['Timesheet blank.xlsx', 'Timesheets'] },
    asks: [
      { say: 'do my timesheet for week 2, 36 hours and 95 kilometers', values: { 52: '2', '38.5': '36', 140: '95' } },
      { say: 'I need the timesheet for week 3, I drove 210 kilometers and worked 41.5 hours', values: { 52: '3', '38.5': '41.5', 140: '210' } },
      { say: 'week 4 is over, thirty-two hours it was, and only 60 kilometers this time, put it on paper for me', values: { 52: '4', '38.5': '32', 140: '60' } },
    ],
  },
  {
    name: 'door sign', kind: 'a template filled in and printed to PDF, the print box cancelled once', shown: { day: 'Friday', time: '8:30' }, other: { day: 'Tuesday', time: '10:15' },
    files: () => ({ 'Documents/Door sign.docx': 'We are closed on [Day].\nThe next morning we open at [Time].' }), start: (d) => d.start(d.at('Documents/Door sign.docx')),
    async show(h, v) {
      await h.key('ctrl+h'); await h.type('[Day]'); await h.key('tab'); await h.type(v.day); await h.click('Replace All');
      await h.click('Find what:'); await h.key('ctrl+a'); await h.type('[Time]'); await h.key('tab'); await h.type(v.time); await h.click('Replace All'); await h.click('Close');
      await h.key('ctrl+p'); await h.click('Cancel'); // one more look at the page
      await h.key('ctrl+p'); await h.click('Printer'); await h.click('Microsoft Print to PDF'); await h.click('Print');
      await h.type(`Closed ${v.day}`); await h.key('enter');
    },
    changes: (v) => [v.day, v.time, `Closed ${v.day}`], say: (v) => `for ${v.day} with time ${v.time}`, ask: (v) => [[/file name|closed friday/i, `Closed ${v.day}`], [/time|8:30|open/i, v.time], [/./, v.day]],
    renamed: (k) => k.GERMAN, surprise: { exe: 'winword', kind: 'tip' },
    way: (v) => {
      const name = [`set "File name:": Closed ${v.day}`, 'press Save'], print = ['set Printer: Microsoft Print to PDF', 'press Print', 'expect Save Print Output As', ...name], out = ['key ctrl+p', 'expect Printer', ...print];
      const day = ['set "Find what:": [Day]', `set "Replace with:": ${v.day}`, 'press Replace All'], time = ['set "Find what:": [Time]', `set "Replace with:": ${v.time}`, 'press Replace All'];
      const text = (d) => (d.front?.owner || d.front)?.state.text || '';
      return [[always, ['file Door sign.docx', 'expect Page 1 content']], [doc('Door sign.docx'), ['key ctrl+h', 'expect Find what:']], [front('Replace'), [...day, ...time, 'key esc', ...out]],
        [(d) => doc('Door sign.docx')(d) && !/\[(?:Day|Time)\]/.test(text(d)), out], [front('Print'), print], [front('Save As'), name]];
    },
    goal: (v) => ({ files: { [`Documents/Closed ${v.day}.pdf`]: has(`We are closed on ${v.day}.\nThe next morning we open at ${v.time}.`) } }),
    truth: { changes: { Friday: 'day', '8:30': 'when it opens again' }, stays: ['[Day]', '[Time]', 'Microsoft Print to PDF'] },
    asks: [
      { say: 'make the door sign for Monday, opening at 9:00', values: { Friday: 'Monday', '8:30': '9:00' } },
      { say: 'I need the sign again, we’re closed on Wednesday and open at 7:45 the day after', values: { Friday: 'Wednesday', '8:30': '7:45' } },
      { say: 'nobody is here on Thursday, tell the customers that we’re back at half past nine the next morning', values: { Friday: 'Thursday', '8:30': '9:30' } },
    ],
  },
  {
    name: 'reading club', kind: 'a calendar entry, then a mail that says the same date', shown: { date: '01/21/2027', book: 'Quiet Rivers' }, other: { date: '02/18/2027', book: 'The Old Harbor' },
    files: () => ({}), start: (d) => d.browse('calendar.example.com'),
    async show(h, v) {
      await h.click('New event'); await h.click('Title'); await h.type('Reading club'); await h.key('tab'); await h.type(v.date); await h.key('tab'); await h.type('19:00'); await h.click('Save');
      await h.taskbar('Outlook'); await h.click('New mail');
      await h.type('clib'); await h.key('backspace'); await h.key('backspace'); await h.type('ub@example.com'); await h.key('tab'); await h.type('Reading club'); await h.key('tab');
      await h.type(meeting(v)); await h.click('Send');
    },
    changes: (v) => [v.date, v.book, meeting(v)], say: (v) => `with date ${v.date}, book ${v.book}`, ask: (v) => [[/we meet|message|body|text/i, meeting(v)], [/book|quiet/i, v.book], [/./, v.date]],
    renamed: { Save: 'Done', 'New event': 'Create', Send: 'Send now' }, surprise: { exe: 'outlook', kind: 'update' },
    way: (v) => [[always, ['open https://calendar.example.com/new', 'expect Start time']], [page('calendar.example.com/new'), ['set Title: Reading club', `set Date: ${v.date}`, 'set Start time: 19:00', 'press Save', 'expect Event saved']], ...mailing('club@example.com', 'Reading club', meeting(v), (d) => d.log.submitted.length > 0)],
    goal: (v) => ({ submitted: [{ form: 'event', Title: 'Reading club', Date: v.date, 'Start time': '19:00' }], sent: [{ to: 'club@example.com', subject: 'Reading club', body: meeting(v) }] }),
    truth: { changes: { '01/21/2027': 'date', 'Quiet Rivers': 'book' }, stays: ['Reading club', '19:00', 'club@example.com'] },
    asks: [
      { say: 'set up the reading club for 03/18/2027, the book is Winter Garden', values: { '01/21/2027': '03/18/2027', 'Quiet Rivers': 'Winter Garden' } },
      { say: 'next reading club is on April 15th 2027 and we’re reading A Long Road', values: { '01/21/2027': '04/15/2027', 'Quiet Rivers': 'A Long Road' } },
      { say: 'we want to talk about Paper Boats next, on the twentieth of May 2027, tell the club and put it in my calendar', values: { '01/21/2027': '05/20/2027', 'Quiet Rivers': 'Paper Boats' } },
    ],
  },
  {
    name: 'payment reminder', kind: 'an invoice fetched from the web and a mail about it, a number mistyped', shown: { n: '1044', to: 'baker@example.com' }, other: { n: '1045', to: 'carter@example.com' },
    files: () => ({}), start: (d) => { d.start('Outlook'); d.browse('portal.example.com/invoices'); },
    async show(h, v) {
      await h.click('Search invoices'); await h.type('1404'); await h.key('enter'); // finds nothing
      await h.click('Search invoices'); await h.key('ctrl+a'); await h.type(v.n); await h.key('enter'); await h.click('Download');
      await h.taskbar('Outlook'); await h.click('New mail');
      await h.type(v.to); await h.key('tab'); await h.type('Payment reminder'); await h.key('tab'); await h.type(unpaid(v)); await h.click('Send');
    },
    changes: (v) => [v.n, v.to, unpaid(v)], say: (v) => `for invoice ${v.n} to ${v.to}`, ask: (v) => [[/still open|message|body|text/i, unpaid(v)], [/@|mail|recipient|\bto\b/i, v.to], [/./, v.n]],
    renamed: { Search: 'Find', Download: 'Get PDF', 'New mail': 'New message' }, surprise: { exe: 'chrome', kind: 'cookie' },
    way: (v) => [[always, ['open https://portal.example.com/invoices', 'expect Search invoices']], [page('portal.example.com/invoices'), [`set Search invoices: ${v.n}`, 'press Search', 'press Download', 'expect downloaded']], ...mailing(v.to, 'Payment reminder', unpaid(v), there(`Downloads/Invoice-${v.n}.pdf`))],
    goal: (v) => ({ files: { [`Downloads/Invoice-${v.n}.pdf`]: has(`Invoice ${v.n}`) }, sent: [{ to: v.to, subject: 'Payment reminder', body: unpaid(v) }] }),
    truth: { changes: { 1044: 'invoice number', 'baker@example.com': 'who has to pay' }, stays: ['Payment reminder'] },
    asks: [
      { say: 'send a payment reminder for 1042 to miller@example.com', values: { 1044: '1042', 'baker@example.com': 'miller@example.com' } },
      { say: 'another reminder please, office@example.com still hasn’t paid invoice 1045', values: { 1044: '1045', 'baker@example.com': 'office@example.com' } },
      { say: 'number 1041 is still open too, get it and write to dana@example.com about it', values: { 1044: '1041', 'baker@example.com': 'dana@example.com' } },
    ],
  },
  {
    name: 'flyer picture', kind: 'a picture exported and filed into another folder, its width typed twice', shown: { to: 'Summer sale', width: '600' }, other: { to: 'Open house', width: '1200' },
    files: (k) => ({ 'Pictures/market.png': k.picture('png', 2400, 1200), 'Documents/Flyers/Spring sale.jpg': k.picture('jpg', 600, 300) }), start: (d) => { d.start(d.at('Pictures')); d.start(d.at('Pictures/market.png')); },
    async show(h, v) {
      await h.click('File'); await h.click('Export…'); await h.key('ctrl+a'); await h.type(v.to);
      await h.click('Width'); await h.key('ctrl+a'); await h.type('60'); await h.key('ctrl+a'); await h.type(v.width); await h.click('Export');
      await h.taskbar('File Explorer'); await h.click(`${v.to}.jpg`); await h.key('ctrl+x');
      await h.click('Documents'); await h.double('Flyers'); await h.key('ctrl+v');
    },
    changes: (v) => [v.to, v.width, `${v.to}.jpg`], say: (v) => `with file name ${v.to}, width ${v.width}`, ask: (v) => [[/width|wide|size|\b600\b/i, v.width], [/\.jpg/i, `${v.to}.jpg`], [/./, v.to]],
    renamed: { 'Export…': 'Save picture as…', Export: 'Save picture', Cut: 'Ausschneiden', Paste: 'Einfügen' }, surprise: { exe: 'explorer', kind: 'tip' },
    way: (v) => {
      const file = [`disk move Pictures\\${v.to}.jpg => Documents\\Flyers`];
      return [[always, ['file market.png', 'expect Canvas']], [doc('market.png'), ['press File', 'press Export…', 'expect File name']], [front('Export'), [`set File name: ${v.to}`, 'set Format: JPG', `set Width: ${v.width}`, 'press Export', ...file]], [there(`Pictures/${v.to}.jpg`), file]];
    },
    goal: (v, k) => ({ files: { [`Documents/Flyers/${v.to}.jpg`]: (b, at) => { const m = k.measure(at); return m.kind === 'jpg' && m.w === Number(v.width) && m.h === m.w / 2; } } }),
    truth: { changes: { 'Summer sale': 'name of the flyer', 600: 'width' }, stays: ['Flyers'] },
    asks: [
      { say: 'make a flyer picture called Winter sale, 800 wide', values: { 'Summer sale': 'Winter sale', 600: '800' } },
      { say: 'the same picture for the flyers again, width 1000 and name it Garden party', values: { 'Summer sale': 'Garden party', 600: '1000' } },
      { say: 'we’re doing a Book fair flyer, I want the market picture in there at 400 pixels', values: { 'Summer sale': 'Book fair', 600: '400' } },
    ],
  },
  {
    name: 'bedtime', kind: 'two Windows switches, one on and one off, past a wrong page', shown: {}, other: { on: true }, // the other time the night light is on already, and has to stay so
    files: () => ({}), start: (d, v) => { d.settings['Night light'] = !!v.on; d.start('Settings'); },
    async show(h) {
      await h.click('Personalization'); await h.click('System'); await h.click('Display'); await h.click('turn:Night light');
      await h.click('Bluetooth & devices'); await h.click('turn:Bluetooth');
    },
    changes: () => [], say: () => '', ask: () => [[/bluetooth/i, 'off'], [/./, 'on']],
    renamed: { 'Night light': 'Blue light filter', Bluetooth: 'Bluetooth radio' }, surprise: { exe: 'systemsettings', kind: 'update' },
    way: () => {
      const radio = ['open ms-settings:bluetooth', 'expect Bluetooth'], lit = (d) => d.settings['Night light'];
      return [[always, ['open ms-settings:display', 'expect Night light']], [(d) => setting('Display')(d) && !lit(d), ['press Night light', ...radio]], [(d) => setting('Bluetooth & devices')(d) && lit(d), ['press Bluetooth']], [(d) => !setting('Bluetooth & devices')(d) && lit(d), [...radio, 'press Bluetooth']]];
    },
    goal: () => ({ settings: { 'Night light': true, Bluetooth: false } }),
    truth: { changes: {}, stays: ['Night light', 'Bluetooth'] },
    asks: [{ say: 'do my bedtime', values: {} }, { say: 'get the PC ready for the night like I showed you', values: {} }, { say: 'I’m going to bed now, do the usual with the computer', values: {} }],
  },
  {
    name: 'phone list', kind: 'a line added to a note that is there, a digit corrected', shown: { who: 'Robin Carter', tel: '555-0142' }, other: { who: 'Lee Baker', tel: '555-0188' },
    files: () => ({ 'Documents/Phone list.txt': 'Dana Miller 555-0110\nSam Baker 555-0127\n' }), grown: { 'Documents/Phone list.txt': 'Dana Miller 555-0110\nSam Baker 555-0127\nRobin Carter 555-0142\n' }, start: (d) => d.start(d.at('Documents')),
    async show(h, v) {
      await h.double('Phone list.txt'); await h.click('page');
      await h.type(`${v.who} 555-0124`); await h.key('backspace'); await h.key('backspace'); await h.type(v.tel.slice(-2)); await h.key('enter'); await h.key('ctrl+s');
    },
    changes: (v) => [v.who, v.tel, `${v.who} ${v.tel}`], say: (v) => `with name ${v.who}, number ${v.tel}`, ask: (v) => [[/robin carter 555/i, `${v.who} ${v.tel}`], [/number|phone|555/i, v.tel], [/./, v.who]],
    renamed: (k) => k.GERMAN, surprise: { exe: 'notepad', kind: 'update' },
    way: (v, was) => {
      const old = was['Documents/Phone list.txt'].toString(), line = `${v.who} ${v.tel}\n`, reads = (text) => (d) => doc('Phone list.txt')(d) && d.front.state.text === text;
      return [[always, ['file Phone list.txt', 'expect Text editor']], [reads(old), [typed(line), 'key ctrl+s']], [(d) => doc('Phone list.txt')(d) && !reads(old)(d), ['key ctrl+a', typed(old + line), 'key ctrl+s']], [reads(old + line), ['key ctrl+s']]];
    },
    goal: (v, k, was) => ({ files: { 'Documents/Phone list.txt': exactly(`${was['Documents/Phone list.txt']}${v.who} ${v.tel}\n`) } }),
    truth: { changes: { 'Robin Carter': 'name', '555-0142': 'number' }, stays: ['Phone list.txt'] },
    asks: [
      { say: 'add Kim Miller to my phone list, the number is 555-0163', values: { 'Robin Carter': 'Kim Miller', '555-0142': '555-0163' } },
      { say: 'phone list again: 555-0175, that’s Dana Carter', values: { 'Robin Carter': 'Dana Carter', '555-0142': '555-0175' } },
      { say: 'Sam Miller gave me his number, 555-0191, write it down with the others', values: { 'Robin Carter': 'Sam Miller', '555-0142': '555-0191' } },
    ],
  },
];
