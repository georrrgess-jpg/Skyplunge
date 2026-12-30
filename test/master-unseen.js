'use strict';
// Eight more things to show Bob, of the same shape as those in master-bench.js (run them with --set unseen). They were
// written without a look at how he learns, to see what a lesson is worth that nobody has tuned him for. Once he is
// changed because of them they are no longer unseen: write new ones then.
const fs = require('node:fs');
const path = require('node:path');

const has = (...parts) => (b) => parts.every((p) => b.toString('utf8').includes(p));
const front = (name) => (d) => d.front?.app.name === name;
const page = (at) => (d) => front('Google Chrome')(d) && d.front.state.page === at;
const doc = (file) => (d) => !d.front?.owner && path.basename(d.front?.state.file || '') === file;
const always = () => true;
const CLIENTS = { 'Documents/Miller/a.txt': 'Miller', 'Documents/Baker/a.txt': 'Baker' };
const LOG = '12/18/2026 Carter called\n12/20/2026 Baker called';
const stock = (n) => `Article\tIn stock\nPaper\t${n}\nEnvelopes\t7\nPens\t30`;

module.exports = [
  {
    name: 'repair ticket', kind: 'a form by keyboard, with a slip and a drop-down', shown: { what: 'Lamp broken', room: '204' }, other: { what: 'Door stuck', room: '117' },
    files: () => ({}), start: (d) => d.browse('help.example.com/new'),
    async show(h, v) {
      await h.click('Subject'); await h.type(v.what); await h.key('tab');
      await h.type(`${v.room}5`); await h.key('backspace'); await h.key('tab');
      await h.type('H'); // the drop-down goes to High
      await h.click('Send ticket');
    },
    changes: (v) => [v.what, v.room], say: (v) => `with subject ${v.what}, room ${v.room}`, ask: (v) => [[/room/i, v.room], [/priority/i, 'High'], [/./, v.what]],
    renamed: { 'Send ticket': 'Submit', Room: 'Where' }, surprise: { exe: 'chrome', kind: 'cookie' },
    way: (v) => [[always, ['open https://help.example.com/new', 'expect Subject']], [page('help.example.com/new'), [`set Subject: ${v.what}`, `set Room: ${v.room}`, 'set Priority: High', 'press Send ticket']]],
    goal: (v) => ({ submitted: [{ form: 'ticket', Subject: v.what, Room: v.room, Priority: 'High' }] }),
  },
  {
    name: 'paid invoice', kind: 'web download, then filed in a folder', shown: { who: 'Miller', n: '1041' }, other: { who: 'Baker', n: '1043' },
    files: () => CLIENTS, start: (d) => { fs.mkdirSync(d.at('Downloads'), { recursive: true }); d.start(d.at('Downloads')); d.browse('portal.example.com/invoices'); },
    async show(h, v) {
      await h.click('Search invoices'); await h.type(v.who); await h.key('enter');
      await h.click('Status'); await h.click('Paid'); await h.click('Download');
      await h.taskbar('File Explorer');
      await h.click(`Invoice-${v.n}.pdf`); await h.key('ctrl+x'); await h.click('Documents'); await h.double(v.who); await h.key('ctrl+v');
    },
    changes: (v) => [v.who, `Invoice-${v.n}.pdf`, `Invoice-${v.n}`], say: (v) => `for ${v.who}`, ask: (v) => [[/status/i, 'Paid'], [/invoice-|file|number/i, `Invoice-${v.n}.pdf`], [/./, v.who]],
    renamed: { Search: 'Find', Download: 'Get PDF', Paste: 'Einfügen', Cut: 'Ausschneiden' }, surprise: { exe: 'chrome', kind: 'cookie' },
    way: (v) => {
      const file = [`disk move Downloads\\Invoice-${v.n}.pdf => Documents\\${v.who}`];
      return [[always, ['open https://portal.example.com/invoices', 'expect Search invoices']], [page('portal.example.com/invoices'), [`set Search invoices: ${v.who}`, 'press Search', 'set Status: Paid', 'press Download', ...file]], [(d) => fs.existsSync(d.at(`Downloads/Invoice-${v.n}.pdf`)), file]];
    },
    goal: (v) => ({ files: { [`Documents/${v.who}/Invoice-${v.n}.pdf`]: has(`Invoice ${v.n}`, v.who, 'Paid') } }),
  },
  {
    name: 'quiet devices', kind: 'a switch turned off, after a detour', shown: {}, other: { off: true }, // the other time it is off already, and has to stay so
    files: () => ({}), start: (d, v) => { d.settings.Bluetooth = !v.off; d.start('Settings'); },
    async show(h) { await h.click('Display'); await h.click('Back'); await h.click('Bluetooth & devices'); await h.click('turn:Bluetooth'); },
    changes: () => [], say: () => '', ask: () => [[/./, 'off']],
    renamed: { Bluetooth: 'Bluetooth radio' }, surprise: { exe: 'systemsettings', kind: 'tip' },
    way: () => [[always, ['open ms-settings:bluetooth', 'expect Bluetooth']], [(d) => front('Settings')(d) && d.front.state.page === 'Bluetooth & devices', ['press Bluetooth']]],
    goal: () => ({ settings: { 'Night light': false, Bluetooth: false } }),
  },
  {
    name: 'project closing', kind: 'renaming a folder by right-click', shown: { who: 'Miller' }, other: { who: 'Baker' },
    files: () => CLIENTS, start: (d) => d.start(d.at('Documents')),
    async show(h, v) { await h.right(v.who); await h.click('Rename'); await h.type(`${v.who} done`); await h.key('enter'); },
    changes: (v) => [v.who, `${v.who} done`], say: (v) => `for ${v.who}`, ask: (v) => [[/done/i, `${v.who} done`], [/./, v.who]],
    renamed: { Rename: 'Umbenennen', Cut: 'Ausschneiden', Copy: 'Kopieren' }, surprise: { exe: 'explorer', kind: 'tip' },
    way: (v) => [[always, [`disk rename Documents\\${v.who} => ${v.who} done`]]],
    goal: (v) => ({ files: { [`Documents/${v.who} done/a.txt`]: has(v.who) }, gone: [`Documents/${v.who}/a.txt`] }),
  },
  {
    name: 'contract papers', kind: 'two files: one moved, one copied', shown: { who: 'Miller' }, other: { who: 'Baker' },
    files: () => ({ ...CLIENTS, 'Downloads/contract.pdf': 'the contract', 'Downloads/plan.pdf': 'the plan', 'Downloads/letter.pdf': 'a letter' }), start: (d) => d.start(d.at('Downloads')),
    async show(h, v) {
      await h.click('contract.pdf'); await h.click('Cut'); await h.click('Documents'); await h.double(v.who); await h.click('Paste');
      await h.click('Downloads');
      await h.click('plan.pdf'); await h.click('Copy'); await h.click('Documents'); await h.double(v.who); await h.click('Paste');
    },
    changes: (v) => [v.who], say: (v) => `for ${v.who}`, ask: (v) => [[/./, v.who]],
    renamed: { Paste: 'Einfügen', Cut: 'Ausschneiden', Copy: 'Kopieren' }, surprise: { exe: 'explorer', kind: 'update' },
    way: (v) => { const plan = `disk copy Downloads\\plan.pdf => Documents\\${v.who}`; return [[always, [`disk move Downloads\\contract.pdf => Documents\\${v.who}`, plan]], [(d) => fs.existsSync(d.at(`Documents/${v.who}/contract.pdf`)), [plan]]]; },
    goal: (v) => ({ files: { [`Documents/${v.who}/contract.pdf`]: has('the contract'), [`Documents/${v.who}/plan.pdf`]: has('the plan') }, gone: ['Downloads/contract.pdf'] }),
  },
  {
    name: 'welcome mail', kind: 'an address copied from a sheet into a mail', shown: { to: 'miller@example.com', subject: 'Welcome Miller', row: 2 }, other: { to: 'baker@example.com', subject: 'Welcome Baker', row: 3 },
    files: () => ({ 'Documents/Customers.xlsx': 'Customer\tEmail\tCity\nMiller\tmiller@example.com\tToronto\nBaker\tbaker@example.com\tOttawa' }), start: (d) => { d.start('Outlook'); d.start(d.at('Documents/Customers.xlsx')); },
    async show(h, v) {
      await h.click(`B${v.row}`); await h.key('ctrl+c'); await h.taskbar('Outlook');
      await h.click('New mail'); await h.key('ctrl+v'); await h.key('tab'); await h.type(v.subject); await h.key('tab'); await h.type('We are glad to have you.');
      await h.click('Send');
    },
    changes: (v) => [v.to, v.subject], say: (v) => `for ${v.to} with subject ${v.subject}`, ask: (v) => [[/subject/i, v.subject], [/message|body/i, 'We are glad to have you.'], [/\brow\b/i, String(v.row)], [/\bcell\b|\bB\d/, `B${v.row}`], [/./, v.to]],
    renamed: { Send: 'Send now', 'New mail': 'New message' }, surprise: { exe: 'outlook', kind: 'update' },
    way: (v) => [[always, ['open Outlook', 'expect Inbox']], [front('Outlook'), ['press New mail', 'expect Subject']], [front('Message'), [`set To: ${v.to}`, `set Subject: ${v.subject}`, 'key tab', 'type We are glad to have you.', 'press Send']], [(d) => front('Message')(d) && !!d.front.state.body, [`set To: ${v.to}`, `set Subject: ${v.subject}`, 'press Send']]],
    goal: (v) => ({ sent: [{ to: v.to, subject: v.subject, body: 'We are glad to have you.' }] }),
  },
  {
    name: 'paper count', kind: 'a cell of a sheet written over, with a slip', shown: { n: '14' }, other: { n: '25' },
    files: () => ({ 'Documents/Stock.xlsx': stock(20), 'Documents/Letter.docx': 'a letter' }), start: (d) => d.start(d.at('Documents')),
    async show(h, v) {
      await h.double('Stock.xlsx');
      await h.click('B2'); await h.type('41'); await h.key('enter');
      await h.click('B2'); await h.type(v.n); await h.key('enter'); await h.key('ctrl+s');
    },
    changes: (v) => [v.n], say: (v) => `with ${v.n}`, ask: (v) => [[/./, v.n]],
    renamed: { File: 'Datei' }, surprise: { exe: 'excel', kind: 'update' },
    way: (v) => [[always, ['file Stock.xlsx', 'expect Stock']], [doc('Stock.xlsx'), ['cell B2', `type ${v.n}\\n`, 'key ctrl+s']], [(d) => doc('Stock.xlsx')(d) && d.front.state.rows[1]?.[1] === v.n, ['key ctrl+s']]],
    goal: (v) => ({ files: { 'Documents/Stock.xlsx': (b) => b.toString() === stock(v.n) } }),
  },
  {
    name: 'call log', kind: 'a dated line added to a note, after a wrong folder', shown: { who: 'Miller' }, other: { who: 'Dana' },
    files: () => ({ 'Documents/Old/list.txt': 'an old list', 'Documents/Call log.txt': LOG }), grown: { 'Documents/Call log.txt': `${LOG}\n12/22/2026 Miller called` }, // the next one comes below
    start: (d) => d.start(d.at('Documents')),
    async show(h, v) {
      await h.double('Old'); await h.click('Back'); await h.double('Call log.txt');
      await h.key('ctrl+end'); await h.key('enter'); await h.type(`${v.today} ${v.who} called`); await h.key('ctrl+s');
    },
    changes: (v) => [v.who, `${v.who} called`, `${v.today} ${v.who} called`], say: (v) => `for ${v.who}`, ask: (v) => [[/called/i, `${v.today} ${v.who} called`], [/./, v.who]],
    renamed: (k) => k.GERMAN, surprise: { exe: 'notepad', kind: 'tip' },
    way: (v, was) => {
      const all = `${was['Documents/Call log.txt']}\n${v.today} ${v.who} called`;
      return [[always, ['file Call log.txt', 'expect Text editor']], [doc('Call log.txt'), ['key ctrl+end', `type \\n${v.today} ${v.who} called`, 'key ctrl+s']], [(d) => doc('Call log.txt')(d) && d.front.state.text === all, ['key ctrl+s']]];
    },
    goal: (v, k, was) => ({ files: { 'Documents/Call log.txt': (b) => b.toString() === `${was['Documents/Call log.txt']}\n${v.today} ${v.who} called` } }),
  },
];
