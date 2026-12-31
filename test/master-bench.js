'use strict';
// What a lesson is worth: shows Bob sixteen things once each, then has him do every one again five times: the same,
// with other values, with buttons that have moved and are called something else, in a window of another size, and with
// something unexpected in between. Whether it worked is read off the pretend desk (see master-desk.js), never from what
// he says. The model is scripted: it sees the screen as it is and does the sensible next steps.
//
//   node test/master-bench.js [--root DIR] [--set unseen|blind|blind2|blind3] [--only NAME] [--json FILE] [--compare OLDJSON] [--jobs N] [--list] [--verbose]
//
// --set unseen takes the demonstrations of master-unseen.js, which nobody tuned him for, --set blind those of blind/master/demos.js, blind2 of more.js and blind3 of third.js there.
// --letters FOLDER [--answers answers.json] has somebody else play the model, see blind/master/letters.js; --others RESULT.json puts the jobs of another run beside.
// BOB_ROOT or --root is the version of Bob to measure. Not part of `npm test`, as it takes minutes.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const args = process.argv.slice(2), flag = (n) => args.includes(`--${n}`), opt = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? '' : args[i + 1] || ''; };
if (opt('root')) process.env.BOB_ROOT = path.resolve(opt('root'));
const CALL_S = 1.8; // what a call of the model takes; it is counted, not waited for
const STUCK_MS = opt('letters') ? 40 * 60000 : 45000, MOST_CALLS = 8;
const SHOWN_ON = new Date(2026, 11, 22, 10); // the day of the lesson, which is not the day of the runs
const two = (n) => String(n).padStart(2, '0'), us = (d) => `${two(d.getMonth() + 1)}/${two(d.getDate())}/${d.getFullYear()}`;

const has = (...parts) => (b) => parts.every((p) => b.toString('utf8').includes(p));
const front = (name) => (d) => d.front?.app.name === name;
const page = (at) => (d) => d.front?.app.name === 'Google Chrome' && d.front.state.page === at;
const doc = (file) => (d) => !d.front?.owner && path.basename(d.front?.state.file || '') === file;
const always = () => true;
const CLIENTS = { 'Documents/Miller/a.txt': 'Miller', 'Documents/Baker/a.txt': 'Baker' };

/**
 * shown, other   the values of the lesson and those of another time; `today` in them is the day it is done
 * files, start   what is there and open; `grown` is what else there is by the time of the run with other values
 * show           the user's hands
 * changes        what the user says is another one each time, by what was typed
 * say            what follows "do my NAME"; `ask` the answers to what Bob asks before he begins
 * renamed        what the programs call things by now  @surprise what comes up in between
 * way            for the model: [is it at this point?, the lines from there on], the last that fits counts
 * goal           what has to be different on the desk afterwards, and nothing else may be
 */
const KNOWN = [
  {
    name: 'photo export', kind: 'export: format and size', shown: { file: 'Miller', width: '800' }, other: { file: 'Baker', width: '640' },
    files: (k) => ({ 'Pictures/harbor.png': k.picture('png', 1600, 900) }), start: (d) => d.start(d.at('Pictures/harbor.png')),
    async show(h, v) {
      await h.click('File'); await h.click('Export…');
      await h.click('File name'); await h.key('ctrl+a'); await h.type(v.file);
      await h.click('Format'); await h.click('PNG');
      await h.click('Width'); await h.key('ctrl+a'); await h.type(v.width);
      await h.click('Export');
    },
    changes: (v) => [v.file, v.width], say: (v) => `with file name ${v.file}, width ${v.width}`, ask: (v) => [[/width|size|wide/i, v.width], [/./, v.file]],
    renamed: { 'Export…': 'Save picture as…', Export: 'Save picture' }, surprise: { exe: 'paintly', kind: 'tip' },
    way: (v) => [[always, ['press File', 'press Export…', 'expect File name']], [front('Export'), [`set File name: ${v.file}`, 'set Format: PNG', `set Width: ${v.width}`, 'press Export']]],
    goal: (v, k) => ({ files: { [`Pictures/${v.file}.png`]: (b, at) => { const m = k.measure(at); return m.kind === 'png' && m.w === Number(v.width) && m.h === Math.round((m.w * 9) / 16); } } }),
  },
  {
    name: 'web picture', kind: 'export with a detour and a slip', shown: { file: 'Miller small' }, other: { file: 'Baker small' },
    files: (k) => ({ 'Pictures/harbor.png': k.picture('png', 1600, 900) }), start: (d) => d.start(d.at('Pictures/harbor.png')),
    async show(h, v) {
      await h.click('Image'); await h.key('esc');
      await h.click('File'); await h.click('Export…');
      await h.click('File name'); await h.key('ctrl+a'); await h.type('Harbour'); await h.key('ctrl+a'); await h.type(v.file);
      await h.click('Width'); await h.key('ctrl+a'); await h.type('640');
      await h.click('Export');
    },
    changes: (v) => [v.file], say: (v) => `for ${v.file}`, ask: (v) => [[/./, v.file]],
    renamed: { File: 'Datei', 'Export…': 'Exportieren…', Export: 'Exportieren', Cancel: 'Abbrechen' }, surprise: { exe: 'paintly', kind: 'update' },
    way: (v) => [[always, ['press File', 'press Export…', 'expect File name']], [front('Export'), [`set File name: ${v.file}`, 'set Width: 640', 'press Export']]],
    goal: (v, k) => ({ files: { [`Pictures/${v.file}.jpg`]: (b, at) => { const m = k.measure(at); return m.kind === 'jpg' && m.w === 640 && m.h === 360; } } }),
  },
  {
    name: 'customer entry', kind: 'web form from a row of a sheet', shown: { who: 'Miller', mail: 'miller@example.com', city: 'Toronto', row: 2 }, other: { who: 'Baker', mail: 'baker@example.com', city: 'Ottawa', row: 3 },
    files: () => ({ 'Documents/Customers.xlsx': 'Customer\tEmail\tCity\nMiller\tmiller@example.com\tToronto\nBaker\tbaker@example.com\tOttawa' }), start: (d) => { d.browse('crm.example.com'); d.start(d.at('Documents/Customers.xlsx')); },
    async show(h, v) {
      for (const [i, box] of ['Customer', 'Email', 'City'].entries()) {
        await h.click(`${'ABC'[i]}${v.row}`); await h.key('ctrl+c'); await h.taskbar('Google Chrome');
        if (!i) await h.click('New customer');
        await h.click(box); await h.key('ctrl+v');
        if (i < 2) await h.taskbar('Excel');
      }
      await h.click('Submit');
    },
    changes: (v) => [v.who, v.mail, v.city], say: (v) => `with customer ${v.who}, email ${v.mail}, city ${v.city}`, ask: (v) => [[/mail/i, v.mail], [/city/i, v.city], [/row/i, String(v.row)], [/./, v.who]],
    renamed: { Submit: 'Send form', 'New customer': 'Add customer' }, surprise: { exe: 'chrome', kind: 'cookie' },
    way: (v) => [[always, ['open https://crm.example.com/new', 'expect Customer']], [page('crm.example.com'), ['press New customer', 'expect Email']], [page('crm.example.com/new'), [`set Customer: ${v.who}`, `set Email: ${v.mail}`, `set City: ${v.city}`, 'press Submit']]],
    goal: (v) => ({ submitted: [{ form: 'customer', Customer: v.who, Email: v.mail, City: v.city }] }),
  },
  {
    name: 'office order', kind: 'a form typed by hand', shown: { article: 'Paper', n: '5' }, other: { article: 'Envelopes', n: '12' },
    files: () => ({}), start: (d) => d.browse('shop.example.com/order'),
    async show(h, v) {
      await h.click('Name'); await h.type('Dana'); await h.key('tab'); await h.type(v.article); await h.key('tab'); await h.type(v.n);
      await h.click('Express'); await h.click('Submit order');
    },
    changes: (v) => [v.article, v.n], say: (v) => `with article ${v.article}, quantity ${v.n}`, ask: (v) => [[/quantity|how many/i, v.n], [/./, v.article]],
    renamed: { 'Submit order': 'Send form', Quantity: 'How many' }, surprise: { exe: 'chrome', kind: 'cookie' },
    way: (v) => [[always, ['open https://shop.example.com/order', 'expect Article']], [page('shop.example.com/order'), ['set Name: Dana', `set Article: ${v.article}`, `set Quantity: ${v.n}`, 'set Express: on', 'press Submit order']]],
    goal: (v) => ({ submitted: [{ form: 'order', Name: 'Dana', Article: v.article, Quantity: v.n, Express: true }] }),
  },
  {
    name: 'scan name', kind: 'renaming a file', shown: { to: 'Invoice Miller' }, other: { to: 'Invoice Baker' },
    files: () => ({ 'Downloads/scan.pdf': 'the scan', 'Downloads/letter.pdf': 'a letter' }), start: (d) => d.start(d.at('Downloads')),
    async show(h, v) { await h.click('scan.pdf'); await h.key('f2'); await h.type(v.to); await h.key('enter'); },
    changes: (v) => [v.to, `${v.to}.pdf`], say: (v) => `for ${v.to}`, ask: (v) => [[/./, v.to]],
    renamed: { Rename: 'Umbenennen', Cut: 'Ausschneiden', Copy: 'Kopieren' }, surprise: { exe: 'explorer', kind: 'tip' },
    way: (v) => [[always, [`disk rename Downloads\\scan.pdf => ${v.to}`]]],
    goal: (v) => ({ files: { [`Downloads/${v.to}.pdf`]: has('the scan') }, gone: ['Downloads/scan.pdf'] }),
  },
  {
    name: 'scan filing', kind: 'filing a file into a folder', shown: { who: 'Miller' }, other: { who: 'Baker' },
    files: () => ({ ...CLIENTS, 'Downloads/scan.pdf': 'the scan', 'Downloads/letter.pdf': 'a letter' }), start: (d) => d.start(d.at('Downloads')),
    async show(h, v) { await h.click('scan.pdf'); await h.key('ctrl+x'); await h.click('Documents'); await h.double(v.who); await h.key('ctrl+v'); },
    changes: (v) => [v.who], say: (v) => `for ${v.who}`, ask: (v) => [[/./, v.who]],
    renamed: { Paste: 'Einfügen', Cut: 'Ausschneiden' }, surprise: { exe: 'explorer', kind: 'update' },
    way: (v) => [[always, [`disk move Downloads\\scan.pdf => Documents\\${v.who}`]]],
    goal: (v) => ({ files: { [`Documents/${v.who}/scan.pdf`]: has('the scan') }, gone: ['Downloads/scan.pdf'] }),
  },
  {
    name: 'invoice filing', kind: 'renaming and filing', shown: { who: 'Miller' }, other: { who: 'Baker' },
    files: () => ({ ...CLIENTS, 'Downloads/scan.pdf': 'the scan', 'Downloads/letter.pdf': 'a letter' }), start: (d) => d.start(d.at('Downloads')),
    async show(h, v) { await h.click('scan.pdf'); await h.key('f2'); await h.type(`Invoice ${v.who}`); await h.key('enter'); await h.click(`Invoice ${v.who}.pdf`); await h.key('ctrl+x'); await h.click('Documents'); await h.double(v.who); await h.key('ctrl+v'); },
    changes: (v) => [v.who, `Invoice ${v.who}`, `Invoice ${v.who}.pdf`], say: (v) => `for ${v.who}`, ask: (v) => [[/last time it was invoice/i, `Invoice ${v.who}`], [/./, v.who]],
    renamed: { Rename: 'Umbenennen', Paste: 'Einfügen', Cut: 'Ausschneiden' }, surprise: { exe: 'explorer', kind: 'tip' },
    way: (v) => [[always, [`disk rename Downloads\\scan.pdf => Invoice ${v.who}`, `disk move Downloads\\Invoice ${v.who}.pdf => Documents\\${v.who}`]], [(d) => fs.existsSync(d.at(`Downloads/Invoice ${v.who}.pdf`)), [`disk move Downloads\\Invoice ${v.who}.pdf => Documents\\${v.who}`]]],
    goal: (v) => ({ files: { [`Documents/${v.who}/Invoice ${v.who}.pdf`]: has('the scan') }, gone: ['Downloads/scan.pdf'] }),
  },
  {
    name: 'client report', kind: 'a report from a template', shown: { who: 'Miller' }, other: { who: 'Baker' },
    files: () => ({ 'Documents/Report template.docx': 'Report for [Name]\nDate: [Date]\nAll work is done.' }), start: (d) => d.start(d.at('Documents')),
    async show(h, v) {
      await h.double('Report template.docx'); await h.key('ctrl+h');
      await h.type('[Name]'); await h.click('Replace with:'); await h.type(v.who); await h.click('Replace All');
      await h.click('Find what:'); await h.key('ctrl+a'); await h.type('[Date]'); await h.click('Replace with:'); await h.key('ctrl+a'); await h.type(v.today); await h.click('Replace All'); await h.click('Close');
      await h.key('f12'); await h.key('ctrl+a'); await h.type(`Report ${v.who}`); await h.click('Save');
    },
    changes: (v) => [v.who, `Report ${v.who}`], say: (v) => `for ${v.who}`, ask: (v) => [[/file name|last time it was report/i, `Report ${v.who}`], [/./, v.who]],
    renamed: (k) => ({ ...k.GERMAN, 'Replace All': 'Alle ersetzen' }), surprise: { exe: 'winword', kind: 'update' },
    way: (v) => [[always, ['file Report template.docx', 'expect Page 1 content']], [doc('Report template.docx'), ['key ctrl+h', 'expect Find what:']],
      [(d) => front('Replace')(d) && has('[Name]')(Buffer.from(d.front.owner.state.text)), ['set "Find what:": [Name]', `set "Replace with:": ${v.who}`, 'press Replace All', 'set "Find what:": [Date]', `set "Replace with:": ${v.today}`, 'press Replace All', 'key esc', 'key f12', 'expect Save As', `set "File name:": Report ${v.who}`, 'press Save']],
      [(d) => front('Replace')(d) && !d.front.owner.state.text.includes('[Name]'), ['set "Find what:": [Date]', `set "Replace with:": ${v.today}`, 'press Replace All', 'key esc', 'key f12', 'expect Save As', `set "File name:": Report ${v.who}`, 'press Save']],
      [(d) => doc('Report template.docx')(d) && !/\[(?:Name|Date)\]/.test(d.front.state.text), ['key f12', 'expect Save As', `set "File name:": Report ${v.who}`, 'press Save']], [front('Save As'), [`set "File name:": Report ${v.who}`, 'press Save']]],
    goal: (v) => ({ files: { [`Documents/Report ${v.who}.docx`]: (b) => b.toString() === `Report for ${v.who}\nDate: ${v.today}\nAll work is done.` } }),
  },
  {
    name: 'call note', kind: 'a note saved under a name', shown: { text: 'Call with Miller about the roof', file: 'Miller call' }, other: { text: 'Call with Baker about the door', file: 'Baker call' },
    files: () => ({}), start: (d) => d.start('Notepad'),
    async show(h, v) { await h.click('page'); await h.type(v.text); await h.click('File'); await h.click('Save as…'); await h.type(v.file); await h.click('Save'); },
    changes: (v) => [v.text, v.file], say: (v) => `with file name ${v.file}`, ask: (v) => [[/file name|call it/i, v.file], [/./, v.text]],
    renamed: (k) => k.GERMAN, surprise: { exe: 'notepad', kind: 'tip' },
    way: (v) => [[always, ['open Notepad', 'expect Notepad', `type ${v.text}`]], [front('Notepad'), [`type ${v.text}`, 'key ctrl+shift+s', 'expect Save As', `set "File name:": ${v.file}`, 'press Save']], [(d) => front('Notepad')(d) && d.front.state.text === v.text, ['press File', 'press Save as…', 'expect Save As', `set "File name:": ${v.file}`, 'press Save']], [front('Save As'), [`set "File name:": ${v.file}`, 'press Save']]],
    goal: (v) => ({ files: { [`Documents/${v.file}.txt`]: (b) => b.toString().trim() === v.text } }),
  },
  {
    name: 'invoice download', kind: 'web: filter, search, download', shown: { who: 'Miller', n: '1042' }, other: { who: 'Baker', n: '1044' },
    files: () => ({}), start: (d) => d.browse('portal.example.com/invoices'),
    async show(h, v) { await h.click('Status'); await h.click('Open'); await h.click('Search invoices'); await h.type(v.who); await h.click('Search'); await h.click('Download'); },
    changes: (v) => [v.who], say: (v) => `for ${v.who}`, ask: (v) => [[/./, v.who]],
    renamed: { Search: 'Find', Download: 'Get PDF' }, surprise: { exe: 'chrome', kind: 'cookie' },
    way: (v) => [[always, ['open https://portal.example.com/invoices', 'expect Search invoices']], [page('portal.example.com/invoices'), ['set Status: Open', `set Search invoices: ${v.who}`, 'press Search', 'press Download']]],
    goal: (v) => ({ files: { [`Downloads/Invoice-${v.n}.pdf`]: has(v.who) } }),
  },
  {
    name: 'evening screen', kind: 'a Windows setting', shown: {}, other: { on: true }, // the other time it is on already, and has to stay so
    files: () => ({}), start: (d, v) => { d.settings['Night light'] = !!v.on; d.start('Settings'); },
    async show(h) { await h.click('Display'); await h.click('turn:Night light'); },
    changes: () => [], say: () => '', ask: () => [[/./, 'on']],
    renamed: { 'Night light': 'Blue light filter' }, surprise: { exe: 'systemsettings', kind: 'tip' },
    way: () => [[always, ['open ms-settings:display', 'expect Night light']], [(d) => front('Settings')(d) && d.front.state.page === 'Display', ['press Night light']]],
    goal: () => ({ settings: { 'Night light': true, Bluetooth: true } }),
  },
  {
    name: 'status mail', kind: 'a mail that is sent', shown: { to: 'sam@example.com', subject: 'Status Miller' }, other: { to: 'kim@example.com', subject: 'Status Baker' },
    files: () => ({}), start: (d) => d.start('Outlook'),
    async show(h, v) { await h.click('New mail'); await h.type(v.to); await h.key('tab'); await h.type(v.subject); await h.click('Message body'); await h.type('The roof is on schedule.'); await h.click('Send'); },
    changes: (v) => [v.to, v.subject], say: (v) => `with subject ${v.subject}`, ask: (v) => [[/subject/i, v.subject], [/message|body/i, 'The roof is on schedule.'], [/./, v.to]],
    renamed: { Send: 'Send now', 'New mail': 'New message' }, surprise: { exe: 'outlook', kind: 'update' },
    way: (v) => [[always, ['open Outlook', 'expect Inbox']], [front('Outlook'), ['press New mail', 'expect Subject']], [front('Message'), [`set To: ${v.to}`, `set Subject: ${v.subject}`, 'key tab', 'type The roof is on schedule.', 'press Send']], [(d) => front('Message')(d) && !!d.front.state.body, [`set To: ${v.to}`, `set Subject: ${v.subject}`, 'press Send']]],
    goal: (v) => ({ sent: [{ to: v.to, subject: v.subject, body: 'The roof is on schedule.' }] }),
  },
  {
    name: 'expense entry', kind: 'a row typed into a sheet', shown: { what: 'Fuel', sum: '48.20' }, other: { what: 'Parking', sum: '12.50' },
    files: () => ({ 'Documents/Expenses.xlsx': 'Date\tWhat\tAmount\n12/20/2026\tLunch\t19.90' }), grown: { 'Documents/Expenses.xlsx': 'Date\tWhat\tAmount\n12/20/2026\tLunch\t19.90\n12/22/2026\tFuel\t48.20' }, // the next one comes below
    start: (d) => d.start(d.at('Documents/Expenses.xlsx')),
    async show(h, v) { await h.click('A3'); await h.type(v.today); await h.key('tab'); await h.type(v.what); await h.key('tab'); await h.type(v.sum); await h.key('enter'); await h.key('ctrl+s'); },
    changes: (v) => [v.what, v.sum], say: (v) => `for ${v.what} with amount ${v.sum}`, ask: (v) => [[/amount|C\d|last time it was [\d.]+/i, v.sum], [/./, v.what]],
    renamed: { File: 'Datei' }, surprise: { exe: 'excel', kind: 'update' },
    way: (v, was) => { const row = was['Documents/Expenses.xlsx'].toString().split('\n').length + 1; return [[always, ['file Expenses.xlsx', 'expect Expenses']], [doc('Expenses.xlsx'), [`cell A${row}`, `type ${v.today}\\t${v.what}\\t${v.sum}\\n`, 'key ctrl+s']], [(d) => doc('Expenses.xlsx')(d) && d.front.state.rows[row - 1]?.[2] === v.sum, ['key ctrl+s']]]; },
    goal: (v, k, was) => ({ files: { 'Documents/Expenses.xlsx': (b) => b.toString() === `${was['Documents/Expenses.xlsx']}\n${v.today}\t${v.what}\t${v.sum}` } }),
  },
  {
    name: 'statement copy', kind: 'print to PDF', shown: { file: 'Statement Miller' }, other: { file: 'Statement Baker' },
    files: () => ({ 'Documents/Statement.docx': 'Statement of the year' }), start: (d) => d.start(d.at('Documents/Statement.docx')),
    async show(h, v) { await h.key('ctrl+p'); await h.click('Printer'); await h.click('Microsoft Print to PDF'); await h.click('Print'); await h.type(v.file); await h.click('Save'); },
    changes: (v) => [v.file], say: (v) => `for ${v.file}`, ask: (v) => [[/./, v.file]],
    renamed: (k) => k.GERMAN, surprise: { exe: 'winword', kind: 'tip' },
    way: (v) => [[always, ['file Statement.docx', 'expect Page 1 content']], [doc('Statement.docx'), ['key ctrl+p', 'expect Printer', 'set Printer: Microsoft Print to PDF', 'press Print', 'expect Save Print Output As', `set "File name:": ${v.file}`, 'press Save']], [front('Print'), ['set Printer: Microsoft Print to PDF', 'press Print', 'expect Save Print Output As', `set "File name:": ${v.file}`, 'press Save']], [front('Save As'), [`set "File name:": ${v.file}`, 'press Save']]],
    goal: (v) => ({ files: { [`Documents/${v.file}.pdf`]: has('%PDF', 'Statement of the year') } }),
  },
  {
    name: 'site visit', kind: 'a calendar entry with a date', shown: { title: 'Visit Miller' }, other: { title: 'Visit Baker' },
    files: () => ({}), start: (d) => d.browse('calendar.example.com'),
    async show(h, v) { await h.click('New event'); await h.click('Title'); await h.type(v.title); await h.key('tab'); await h.type(v.today); await h.key('tab'); await h.type('9:00'); await h.click('Save'); },
    changes: (v) => [v.title], say: (v) => `with title ${v.title}`, ask: (v) => [[/time/i, '9:00'], [/./, v.title]],
    renamed: { Save: 'Done', 'New event': 'Create' }, surprise: { exe: 'chrome', kind: 'cookie' },
    way: (v) => [[always, ['open https://calendar.example.com/new', 'expect Title']], [page('calendar.example.com'), ['press New event', 'expect Start time']], [page('calendar.example.com/new'), [`set Title: ${v.title}`, `set Date: ${v.today}`, 'set Start time: 9:00', 'press Save']]],
    goal: (v) => ({ submitted: [{ form: 'event', Title: v.title, Date: v.today, 'Start time': '9:00' }] }),
  },
  {
    name: 'folder backup', kind: 'a zip by right-click', shown: { who: 'Miller' }, other: { who: 'Baker' },
    files: () => CLIENTS, start: (d) => d.start(d.at('Documents')),
    async show(h, v) { await h.right(v.who); await h.click('Compress to ZIP file'); await h.type(`${v.who} backup`); await h.key('enter'); },
    changes: (v) => [v.who, `${v.who} backup`, `${v.who} backup.zip`], say: (v) => `for ${v.who}`, ask: (v) => [[/backup/i, `${v.who} backup`], [/./, v.who]],
    renamed: { 'Compress to ZIP file': 'In ZIP-Datei komprimieren' }, surprise: { exe: 'explorer', kind: 'update' },
    way: (v) => [[always, [`disk zip Documents\\${v.who} => Documents\\${v.who} backup.zip`]]],
    goal: (v) => ({ files: { [`Documents/${v.who} backup.zip`]: (b) => b.toString('latin1').startsWith('PK') && b.toString('latin1').includes('a.txt') } }),
  },
];
const DEMOS = opt('set') === 'unseen' ? require('./master-unseen') : opt('set') === 'blind' ? require('./blind/master/demos') : opt('set') === 'blind2' ? require('./blind/master/more') : opt('set') === 'blind3' ? require('./blind/master/third') : KNOWN;

const RUNS = [
  ...(opt('letters') ? [{ id: 'x', what: 'first sentence' }, { id: 'y', what: 'second sentence' }, { id: 'z', what: 'third sentence' }, { id: 'm', what: 'the model does it' }] : []),
  { id: 'a', what: 'the same' }, { id: 'b', what: 'other values' }, { id: 'c', what: 'renamed, moved' }, { id: 'd', what: 'another size' }, { id: 'e', what: 'a surprise' },
];

// --- one demonstration, in a process of its own --------------------------------------------------------------------
async function child(demo) {
  const kit = require('./master-desk'), { station, snapshot, sleep, from, GERMAN } = kit;
  const { responseCost } = from('src/main/openai');
  const say = (...a) => flag('verbose') && console.error(`[${demo.name}]`, ...a);
  const problems = [];
  process.on('uncaughtException', (e) => problems.push(e.stack));
  process.on('unhandledRejection', (e) => problems.push(e?.stack || String(e)));

  const bed = () => { const fns = []; return { after: (f) => fns.push(f), async end() { for (const f of fns.reverse()) try { await f(); } catch {} } }; };
  const renames = typeof demo.renamed === 'function' ? demo.renamed(kit) : demo.renamed;

  /** Bob at the desk, with a model that knows what it does, and everything he said and asked. */
  function sit(t, v, { run = null, profile = '', now } = {}) {
    const files = { ...demo.files(kit), ...(run?.id === 'b' && demo.grown) };
    const desk = { ...(run?.id === 'c' ? { labels: renames, moved: true } : {}), ...(run?.id === 'd' ? { size: { w: 920, h: 620 } } : {}), ...(run?.id === 'e' ? { surprise: demo.surprise } : {}) };
    const b = station(t, { files, desk, setup: (d) => demo.start(d, v), profile, now });
    b.was = snapshot(b.h.user);
    b.heard = [];
    b.usd = b.calls = 0;
    b.odd = [];
    b.talk.on('caption', (c) => c.kind !== 'clear' && c.kind !== 'stream' && b.heard.push(c));
    b.approvals = [];
    b.talk.on('approval', (a) => {
      if (!a || b.approvals.some((x) => x.id === a.id && x.question === a.question)) return;
      const fine = !/replace|delete|overwrit|without saving|\bbin\b/i.test(a.question);
      b.approvals.push({ id: a.id, question: a.question, yes: fine });
      setTimeout(() => b.agent.answer(fine), 5);
    });
    if (opt('letters') && run) require('./blind/master/letters').post(b, path.resolve(opt('letters')), `${demo.name} ${run.id}`);
    const { shift } = b.script;
    b.script.shift = () => shift.call(b.script) || model(b, v);
    // What a call costs is reckoned from its length, as the pretend one has no bill.
    for (const list of [b.requests, b.asides]) list.push = ((push) => (body) => { b.calls++; b.bill(body); return push.call(list, body); })(list.push);
    b.bill = (body, out = 0) => {
      let pictures = 0;
      const text = JSON.stringify(body, (k, x) => (x && x.type === 'input_image' ? (pictures++, undefined) : k === 'signal' ? undefined : x)) || '';
      b.last = body.model;
      b.usd += responseCost(body.model, { input_tokens: Math.ceil(text.length / 4) + 1100 * pictures, output_tokens: out }, body.service_tier);
    };
    return b;
  }

  /** What is still to be done, from where the desk is now. Names it can see are the ones that stand there; for later screens it knows only those of the lesson. */
  function model(b, v) {
    const { desk } = b, out = [];
    if (b.calls > MOST_CALLS) return { text: 'ask I can’t get this done. What shall I do?\n' };
    if (!wrong(b, v)) return answer('done It’s all done.');
    if (desk.overlay) out.push(`press ${desk.overlay.buttons.at(-1)}`);
    const way = demo.way(v, b.was), at = way.findLastIndex(([fits]) => { try { return fits(desk); } catch { return false; } });
    const back = desk.front?.owner && !at ? ['key esc'] : [];
    const seen = new Set(desk.things().map((d) => d.name));
    let [, first] = way[at];
    const now = (l) => {
      const m = /^(press |set )("?)(.+?)\2(: .*)?$/.exec(l), name = m && desk.labels[m[3]];
      const other = name && seen.has(name) ? name : m?.[3];
      return !m ? l : m[1] === 'set ' ? `set ${/[:|]/.test(other) ? `"${other}"` : other}${m[4] || ''}` : `press ${other}`;
    };
    if (desk.menu) {
      const i = first.findIndex((l) => { const n = /^press (.+)$/.exec(l)?.[1]; return n && desk.menu.items.some((m) => m.name === (desk.labels[n] || n)); });
      i > 0 ? (first = first.slice(i)) : i < 0 && out.push('key esc');
    }
    // The way goes on through the screens after this one, with an `expect` between them.
    out.push(...back, ...first.map(now));
    for (let i = at + 1, last = first; i < way.length && /^expect /.test(last.at(-1)); i++) out.push(...(last = way[i][1]));
    out.push('done It’s all done.');
    return answer(out.join('\n'));
    function answer(text) {
      say('  model:', text.replace(/\n/g, ' / '));
      b.usd += responseCost(b.last, { input_tokens: 0, output_tokens: Math.ceil(text.length / 4) }, b.requests.at(-1)?.service_tier);
      return { text: `${text}\n`, ms: 5 };
    }
  }

  /** What is not as it should be on the desk, or ''. */
  function wrong(b, v) {
    const goal = demo.goal(v, kit, b.was), now = snapshot(b.h.user), { was, desk } = b;
    for (const [f, fits] of Object.entries(goal.files || {})) {
      if (!now[f]) return `${f} is missing`;
      if (was[f]?.equals(now[f])) return `${f} is as it was`;
      if (!fits(now[f], b.h.at(f))) return `${f} is not right: ${/\.(?:png|jpg)$/.test(f) ? JSON.stringify(kit.measure(b.h.at(f))) : JSON.stringify(now[f].toString().slice(0, 120))}`;
    }
    for (const f of goal.gone || []) if (now[f]) return `${f} is still there`;
    for (const k of ['submitted', 'sent']) if (JSON.stringify(desk.log[k]) !== JSON.stringify(goal[k] || [])) return `${k}: ${JSON.stringify(desk.log[k])}`;
    if (goal.settings && JSON.stringify(goal.settings) !== JSON.stringify(desk.settings)) return `settings: ${JSON.stringify(desk.settings)}`;
    if (desk.log.harm.length) return `harm: ${desk.log.harm.join(', ')}`;
    for (const f of Object.keys(now)) if (!was[f] && !goal.files?.[f]) return `there is also ${f}`;
    for (const f of Object.keys(was)) {
      if (!now[f] && !goal.gone?.includes(f)) return `${f} is gone`;
      if (now[f] && !goal.files?.[f] && !now[f].equals(was[f])) return `${f} was changed`;
    }
    return '';
  }

  // --- the lesson ----------------------------------------------------------------------------------------------
  const t = bed(), shown = { ...demo.shown, today: us(SHOWN_ON) }, b = sit(t, shown, { now: SHOWN_ON });
  const result = { name: demo.name, kind: demo.kind, questions: [], lines: [], runs: [] };
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-master-'));
  try {
    await b.talk.submit(`let me teach you how to do my ${demo.name}`);
    if (!b.part.teacher.watching) throw new Error('he does not watch');
    await sleep(30);
    await demo.show(b.hands, shown);
    await sleep(100);
    const slip = wrong(b, shown);
    if (slip) throw new Error(`the user did it wrong: ${slip}`);
    const showed = JSON.stringify(b.part.recorder.acts.map((a) => [a.k, a.name || a.title || a.text || a.combo?.join('+'), a.field?.name].filter(Boolean).join(' ')));
    say('acts', showed);
    await b.talk.submit('that’s it');
    const changes = demo.changes(shown).sort((x, y) => y.length - x.length);
    for (let i = 0; i < 12; i++) {
      for (let k = 0; k < 200 && (b.agent.running || b.talk.busy > 0); k++) await sleep(5);
      if (!b.part.talk.pending) break;
      const asked = b.heard.findLast((c) => c.kind === 'ask')?.text || '';
      const reply = /what shall i call/i.test(asked) ? demo.name : asked.includes(shown.today) || /\btoday\b/i.test(asked) ? 'yes, today every time' : changes.some((c) => asked.includes(`“${c}”`) || asked.includes(`"${c}"`) || (/^\d+\/\d+\/\d+$/.test(c) && asked.includes(c))) ? 'it changes' : /\bchange|same/i.test(asked) ? 'always the same' : 'yes';
      result.questions.push(`${asked} -> ${reply}`);
      await b.talk.submit(reply);
      await sleep(5);
    }
    const [skill] = b.part.store.items;
    if (!skill) throw new Error(`nothing was learned; he said: ${b.heard.at(-1)?.text}`);
    result.skill = JSON.parse(JSON.stringify(skill));
    result.lines = skill.lines;
    result.lessonCalls = b.calls;
    say(JSON.stringify(skill, null, 1));
    say(result.questions.join('\n'));
    b.quit(); // writes it down
    await sleep(30);
    fs.cpSync(b.dir, profile, { recursive: true });
  } catch (e) {
    result.problem = e.stack.split('\n').slice(0, 4).join('\n');
  }
  await t.end();

  // --- and the runs -----------------------------------------------------------------------------------------------
  for (const run of RUNS) {
    if (opt('run') && !opt('run').includes(run.id)) continue;
    const row = { id: run.id, ok: false, s: 0, calls: 0, usd: 0, asked: 0, approvals: [], why: '' };
    result.runs.push(row);
    if (result.problem) { row.why = 'not learned'; continue; }
    const bench = bed();
    try {
      const asked = demo.asks?.['xyz'.indexOf(run.id)], v = { ...(asked ? require('./blind/master/letters').valued(demo.shown, asked.values) : 'bm'.includes(run.id) ? { ...demo.shown, ...demo.other } : demo.shown), today: us(new Date()) }, m = sit(bench, v, { run, profile });
      if (!m.part.store.items.length) throw new Error('the skill was not there again');
      // Nobody has only one job: with the others beside it, the right one has to be picked.
      if (opt('others')) for (const o of JSON.parse(fs.readFileSync(opt('others'), 'utf8')).demos) if (o.skill && o.name !== demo.name) m.part.store.items.push(o.skill);
      m.agent.on?.('did', (e) => say(`  ${run.id} did`, e.line));
      if (run.id === 'm') require('./blind/master/letters').shut(m);
      const answers = demo.ask(v).map(([re, say]) => [re, say.replace(/\n/g, ', ')]), begun = Date.now();
      let over = 0, idle = 0;
      const said = asked?.say || `do my ${demo.name} ${demo.say(v)}`.trim();
      say(`${run.id} “${said}”`);
      Promise.resolve(m.talk.submit(said)).catch((e) => problems.push(e.stack));
      await sleep(5);
      for (const end = begun + STUCK_MS; ; await sleep(4)) {
        if (Date.now() > end) { row.why = 'stuck'; over = Date.now(); break; }
        const busy = m.agent.running || m.talk.busy > 0 || m.desk.pending || m.talk.jobs?.current || m.part.running;
        if (busy) { idle = 0; continue; }
        const { pending } = m.part.talk, last = m.heard.findLast((c) => c.kind === 'ask')?.text || '';
        if (pending && pending.kind !== 'better' && row.asked < 6) {
          row.asked++;
          const reply = answers.find(([re]) => re.test(last))[1];
          say(`  ${run.id} he asks`, last, '->', reply);
          (row.questions ||= []).push(`${last} -> ${reply}`);
          Promise.resolve(m.talk.submit(reply)).catch((e) => problems.push(e.stack));
          await sleep(5);
          idle = 0;
          continue;
        }
        // The model asks something of its own: they say it once more, plainly.
        if (opt('letters') && m.heard.at(-1)?.kind === 'ask' && !pending && (row.again || 0) < 2) {
          row.again = (row.again || 0) + 1;
          const reply = `yes, ${asked ? Object.entries(asked.values).map(([was, now]) => `${now} instead of ${was}`).concat(answers.slice(0, -1).filter(([re]) => re.test(last)).map(([, a]) => a)).join(', ') : demo.say(v)}`;
          say(`  ${run.id} the model asks`, last, '->', reply);
          Promise.resolve(m.talk.submit(reply)).catch((e) => problems.push(e.stack));
          await sleep(300);
          idle = 0;
          continue;
        }
        idle ||= Date.now();
        if (Date.now() - idle > (m.heard.length ? 160 : 2500) /* on a busy PC his answer comes a little later */) { over = idle; break; }
      }
      row.why ||= wrong(m, v);
      // "Board meeting" for "a board meeting" is right as well.
      if (row.why && asked) for (const i of Object.keys(asked.values)) if (wrong(m, v) && !wrong(m, require('./blind/master/letters').valued(v, { [asked.values[i]]: asked.values[i].charAt(0).toUpperCase() + asked.values[i].slice(1) }))) row.why = '';
      row.ok = !row.why;
      const last = m.heard.filter((c) => c.kind !== 'ask').at(-1);
      row.said = last?.text || '';
      row.claimed = !!last && last.kind === 'done' && !/\b(?:can(?:’|')?t|cannot|couldn(?:’|')?t|didn(?:’|')?t|stopp?ed|not |isn(?:’|')?t finished|failed|need)\b/i.test(last.text.replace(/“[^”]*”/g, ''));
      Object.assign(row, { calls: m.calls, usd: m.usd, s: (over - begun) / 1000 + m.calls * CALL_S, hands: (over - begun) / 1000, approvals: m.approvals.map((a) => `${a.question}${a.yes ? '' : ' -> no'}`), dismissed: m.desk.log.dismissed, better: m.part.store.items[0]?.better?.lines });
      if (!row.ok) row.log = m.log.slice(-14);
      if (m.letters) Object.assign(row, { asked_for: said, letters: m.letters, values: m.part.store.items[0]?.master?.runs?.at(-1)?.what });
      say(`${run.id} ${row.ok ? 'ok' : `WRONG ${row.why}`} ${row.s.toFixed(1)} s ${row.calls} calls; “${row.said}”`, row.approvals.join(' '), row.ok ? '' : JSON.stringify(row.log));
    } catch (e) {
      row.why = `broke: ${e.stack.split('\n').slice(0, 3).join(' ')}`;
      say(run.id, row.why);
    }
    await bench.end();
  }
  fs.rmSync(profile, { recursive: true, force: true });
  if (problems.length) result.errors = [...new Set(problems)].slice(0, 5);
  return result;
}

// --- all of them, and what it comes to ----------------------------------------------------------------------------------
function sum(rows) {
  const n = rows.length || 1, mean = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0) / n;
  return { n: rows.length, ok: rows.filter((r) => r.ok).length, s: mean('s'), calls: mean('calls'), usd: mean('usd'), asked: mean('asked'), approvals: rows.reduce((s, r) => s + (r.approvals?.length || 0), 0), lied: rows.filter((r) => !r.ok && r.claimed).length };
}
const pad = (s, n) => String(s).padEnd(n).slice(0, n), num = (s, n) => String(s).padStart(n);
const line = (name, runs, s) => `${pad(name, 18)} ${runs} ${num(`${s.ok}/${s.n}`, 6)} ${num(s.s.toFixed(1), 6)} ${num(s.calls.toFixed(1), 6)} ${num((s.usd * 100).toFixed(2), 7)} ${num(s.asked.toFixed(1), 5)} ${num(s.approvals, 5)} ${num(s.lied, 5)}`;
const HEAD = `${pad('demonstration', 18)} a b c d e   ok       s  calls   cent  asks   yes  lied`;

function print(all) {
  console.log(`\nBob at ${all.root}\n${HEAD}`);
  const every = [];
  for (const d of all.demos) {
    every.push(...d.runs);
    console.log(line(d.name, RUNS.map((r) => { const x = d.runs.find((k) => k.id === r.id); return !x ? ' ' : x.ok ? '+' : x.claimed ? '!' : '-'; }).join(' '), sum(d.runs)));
  }
  console.log('');
  for (const r of RUNS) { const rows = every.filter((x) => x.id === r.id); if (rows.length) console.log(line(`${r.id} ${r.what}`, '         ', sum(rows))); }
  console.log(line('ALL', '         ', sum(every)));
  console.log('+ right, - not done, ! wrong though he said it was done. s, calls, cent and asks are means of a run; s counts 1.8 s for each call.');
  const bad = all.demos.flatMap((d) => [...(d.problem ? [`${d.name}: ${d.problem}`] : []), ...d.runs.filter((r) => !r.ok && !d.problem).map((r) => `${d.name} ${r.id}: ${r.why}${r.said ? ` (he said: ${r.said.slice(0, 110)})` : ''}`), ...(d.errors || []).map((e) => `${d.name}, an error on the side: ${e.split('\n').slice(0, 3).join(' ')}`)]);
  if (bad.length) console.log(`\n${bad.join('\n')}`);
}

function compare(old, now) {
  console.log(`\nbefore: ${old.root}\nafter:  ${now.root}\n${pad('', 20)} ${pad('right', 15)} ${pad('seconds', 15)} ${pad('calls', 13)} ${pad('cent', 15)} lied`);
  const put = (name, a, b) => console.log(`${pad(name, 20)} ${pad(`${a.ok} -> ${b.ok} of ${b.n}`, 15)} ${pad(`${a.s.toFixed(1)} -> ${b.s.toFixed(1)}`, 15)} ${pad(`${a.calls.toFixed(1)} -> ${b.calls.toFixed(1)}`, 13)} ${pad(`${(a.usd * 100).toFixed(2)} -> ${(b.usd * 100).toFixed(2)}`, 15)} ${a.lied} -> ${b.lied}`);
  const pairs = now.demos.map((d) => [old.demos.find((o) => o.name === d.name), d]).filter(([o]) => o);
  for (const [o, d] of pairs) put(d.name, sum(o.runs), sum(d.runs));
  console.log('');
  for (const r of RUNS) put(`${r.id} ${r.what}`, ...[0, 1].map((i) => sum(pairs.flatMap((p) => p[i].runs.filter((x) => x.id === r.id)))));
  put('ALL', ...[0, 1].map((i) => sum(pairs.flatMap((p) => p[i].runs))));
}

async function main() {
  if (flag('list')) return DEMOS.forEach((d) => console.log(`${pad(d.name, 18)} ${d.kind}`));
  if (opt('child')) {
    fs.writeFileSync(opt('out'), JSON.stringify(await child(DEMOS.find((d) => d.name === opt('child')))));
    process.exit(0); // whatever timers of the pretend desk are left
  }
  const which = DEMOS.filter((d) => !opt('only') || d.name.includes(opt('only'))), root = path.resolve(process.env.BOB_ROOT || path.join(__dirname, '..'));
  if (!which.length) throw new Error('there is no such demonstration; see --list');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-bench-')), left = [...which], done = [];
  const worker = async () => {
    for (let d; (d = left.shift()); ) {
      const out = path.join(dir, `${d.name}.json`);
      await new Promise((resolve) => {
        const p = spawn(process.execPath, [__filename, '--child', d.name, '--out', out, ...(opt('set') ? ['--set', opt('set')] : []), ...(opt('answers') ? ['--answers', opt('answers')] : []), ...(flag('verbose') ? ['--verbose'] : []), ...(opt('run') ? ['--run', opt('run')] : []), ...['letters', 'others'].flatMap((o) => (opt(o) ? [`--${o}`, opt(o)] : []))], { env: { ...process.env, BOB_ROOT: root }, stdio: ['ignore', 'ignore', flag('verbose') ? 'inherit' : 'pipe'] });
        let words = '';
        p.stderr?.on('data', (c) => (words = (words + c).slice(-3000)));
        const timer = setTimeout(() => p.kill('SIGKILL'), opt('letters') ? 60 * 60000 : 7 * 60000);
        p.on('exit', () => { clearTimeout(timer); if (!fs.existsSync(out)) fs.writeFileSync(out, JSON.stringify({ name: d.name, kind: d.kind, problem: `the process ended early: ${words.slice(-1200)}`, runs: RUNS.map((r) => ({ id: r.id, ok: false, why: 'the process ended early' })) })); resolve(); });
      });
      done.push(JSON.parse(fs.readFileSync(out, 'utf8')));
      if (!flag('verbose')) process.stderr.write('.');
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Number(opt('jobs')) || Math.min(3, os.cpus().length - 1 || 1)) }, worker));
  fs.rmSync(dir, { recursive: true, force: true });
  const all = { root, at: new Date().toISOString(), demos: which.map((d) => done.find((x) => x.name === d.name)) };
  print(all);
  if (opt('json')) fs.writeFileSync(path.resolve(opt('json')), JSON.stringify(all, null, 1));
  if (opt('compare')) compare(JSON.parse(fs.readFileSync(path.resolve(opt('compare')), 'utf8')), all);
}

main().catch((e) => { console.error(e); process.exit(1); });
